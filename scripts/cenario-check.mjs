#!/usr/bin/env node
// Confere se o cenário da landing está inteiro e pronto para receber dados reais.
// Uso: npm run cenario:check
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public", "cenario");
// Mantenha igual a REQUIRED_ASSETS em src/components/cenario/engine.ts
const REQUIRED = ["lead_de_p_s.png", "lead_de_p_nw.png", "lead_sentado_n_3.png", "lead_sentado_n_4.png", "agent_male_sitting_n_2.png", "persona_feminina_de_p_n.png", "2241.png"];

const results = [];
const check = (ok, label, detail = "") => results.push({ ok, label, detail });

let scene = null;
try {
  scene = JSON.parse(readFileSync(join(pub, "scene-data.json"), "utf8"));
  check(true, "scene-data.json lido", `${scene.layers?.length ?? 0} camadas, formato ${scene.formatVersion ?? 1}`);
} catch (e) {
  check(false, "scene-data.json", String(e.message ?? e));
}

if (scene) {
  const layers = Array.isArray(scene.layers) ? scene.layers : [];
  check(layers.length > 0, "cenário tem camadas");
  check(!!scene.world?.width && !!scene.world?.height, "mundo (world) definido");
  const missingFiles = [...new Set(layers.map((l) => l.path))].filter((p) => !existsSync(join(pub, p)));
  check(missingFiles.length === 0, "todos os PNGs existem em public/cenario", missingFiles.slice(0, 5).join(", "));
  if (scene.floor?.path) check(existsSync(join(pub, scene.floor.path)), "bitmap do chão existe", scene.floor.path);
  const has = (f) => layers.some((l) => l.name === f || l.path.endsWith(`-${f}`) || l.path.endsWith(`_${f}`) || l.path.endsWith(`/${f}`));
  const missingRoles = REQUIRED.filter((f) => !has(f));
  check(missingRoles.length === 0, "assets da mecânica (leads, agente, secretária, cadeira)", missingRoles.join(", "));
  const c = scene.connection ?? {};
  const endpointOk = typeof (c.endpoint ?? "/api/cenario") === "string" && /^(\/|https?:\/\/)/.test(c.endpoint ?? "/api/cenario");
  check(endpointOk, "conexão: endpoint válido", c.endpoint ?? "/api/cenario (padrão)");
  check((c.pollMs ?? 3000) >= 1000, "conexão: pollMs >= 1000", String(c.pollMs ?? 3000));
}

const files = [
  ["src/app/api/cenario/route.ts", "rota de dados reais /api/cenario"],
  ["src/components/cenario/CenarioView.tsx", "landing (CenarioView)"],
  ["src/components/cenario/engine.ts", "motor da cena"],
  ["src/app/page.tsx", "página inicial usa o cenário"],
];
for (const [f, label] of files) check(existsSync(join(root, f)), label, f);
check(readFileSync(join(root, "src/app/page.tsx"), "utf8").includes("CenarioView"), "page.tsx renderiza CenarioView");

let failed = 0;
for (const r of results) {
  if (!r.ok) failed++;
  console.log(`${r.ok ? "✓" : "✗"} ${r.label}${r.detail ? ` — ${r.detail}` : ""}`);
}
console.log(failed ? `\n${failed} problema(s). Corrija antes do deploy.` : "\nTudo conectado e pronto para dados reais.");
process.exit(failed ? 1 : 0);
