/**
 * Versões de chat (modelos) permitidas, do MAIS AVANÇADO ao MAIS LIMITADO.
 * Fonte única para gemini.ts e ai-health. Só estes 4 são usados (atendimento, fallback e testes do robô de saúde).
 */
export const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
];

/** ID curto de cada chat (versão do modelo): cht-gem3.8, cht-gem3.6, cht-gem3.5l, cht-gem3.1l */
export const chatIdOf = (model: string): string => {
  const m = String(model).match(/gemini-(\d+(?:\.\d+)?)-(?:flash)(-lite)?/);
  return m ? `cht-gem${m[1]}${m[2] ? "l" : ""}` : `cht-${String(model).slice(0, 12)}`;
};

/** ID de cada API (key) pela posição na lista de keys: api001, api002… */
export const apiIdAt = (index: number): string => `api${String(index + 1).padStart(3, "0")}`;
