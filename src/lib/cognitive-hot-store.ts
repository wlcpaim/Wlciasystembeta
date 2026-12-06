/** Árvore Cognitive HOT por escopo (robô + fluxo), guardada em Setting `cogtree:<escopo>`. */
import { getSetting, setSetting } from "./db";
import { activeScope, scopeName } from "./scope";
import { cognitiveHotCompose, normalizeCogTree, type CogInput, type CogTree } from "./cognitive-hot";

const key = (scope?: string | null) => `cogtree:${scopeName(scope)}`;

export async function getCogTree(scope?: string | null): Promise<CogTree> {
  try {
    const raw = await getSetting(key(scope));
    return raw ? normalizeCogTree(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export async function setCogTree(scope: string | null | undefined, data: unknown): Promise<CogTree> {
  const tree = normalizeCogTree(data);
  await setSetting(key(scope), JSON.stringify(tree));
  return tree;
}

/** Resposta do Cognitive HOT para a conversa (usa a árvore do fluxo ativo do robô). Nunca lança. */
export async function cognitiveHotReply(botId: string | null | undefined, input: CogInput): Promise<string> {
  let tree: CogTree = {};
  try { tree = await getCogTree(await activeScope(botId ?? null)); } catch { /* usa o padrão */ }
  return cognitiveHotCompose(input, tree);
}
