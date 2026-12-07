/**
 * Lead Lock — Container de isolamento por lead
 * Garante que mensagens do mesmo lead nunca processem em paralelo.
 * Outros leads continuam fluindo normalmente.
 */

type QueueItem = {
  resolve: () => void;
  reject: (err: Error) => void;
};

const locks = new Map<string, boolean>();
const queues = new Map<string, QueueItem[]>();

/**
 * Adquire o lock exclusivo do lead.
 * Se já estiver processando, a chamada fica na fila.
 */
export async function acquireLeadLock(leadKey: string): Promise<() => void> {
  return new Promise((resolve, reject) => {
    const tryAcquire = () => {
      if (!locks.get(leadKey)) {
        locks.set(leadKey, true);
        resolve(() => releaseLeadLock(leadKey));
        return;
      }
      // Já está processando → entra na fila
      const queue = queues.get(leadKey) || [];
      queue.push({ resolve: () => tryAcquire(), reject });
      queues.set(leadKey, queue);
    };

    tryAcquire();
  });
}

function releaseLeadLock(leadKey: string) {
  locks.set(leadKey, false);

  const queue = queues.get(leadKey);
  if (queue && queue.length > 0) {
    const next = queue.shift()!;
    queues.set(leadKey, queue);
    // Libera o próximo da fila
    next.resolve();
  } else {
    // Limpa se a fila esvaziou
    locks.delete(leadKey);
    queues.delete(leadKey);
  }
}

/**
 * Executa uma função com lock exclusivo do lead.
 * Uso: await withLeadLock(telegramUserId, async () => { ... })
 */
export async function withLeadLock<T>(
  leadKey: string,
  fn: () => Promise<T>
): Promise<T> {
  const release = await acquireLeadLock(leadKey);
  let released = false;
  const once = () => { if (!released) { released = true; release(); } };
  // watchdog: libera o lead após 120s (cobre fallbacks de IA + modelos free) para nunca travar
  const wd = setTimeout(once, 120_000);
  try {
    return await fn();
  } finally {
    clearTimeout(wd);
    once();
  }
}

/** Debug / monitoring */
export function getLockStats() {
  return {
    activeLocks: locks.size,
    queuedLeads: queues.size,
    totalQueued: Array.from(queues.values()).reduce((acc, q) => acc + q.length, 0),
  };
}
