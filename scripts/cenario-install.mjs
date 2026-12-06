#!/usr/bin/env node
// Instala na landing a página baixada do Cenário Studio ("Baixar página").
// Uso: npm run cenario:install -- ./pasta-do-zip-extraido
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "public", "cenario");
const srcArg = process.argv[2];
if (!srcArg) {
  console.error("Informe a pasta do ZIP extraído: npm run cenario:install -- ./pagina");
  process.exit(1);
}
const src = resolve(process.cwd(), srcArg);
const need = ["scene-data.json", "assets"];
const lacking = need.filter((n) => !existsSync(join(src, n)));
if (lacking.length) {
  console.error(`Pasta inválida (${src}). Faltando: ${lacking.join(", ")}. Use a página baixada pelo "Baixar página" (v3 ou mais nova).`);
  process.exit(1);
}
const scene = JSON.parse(readFileSync(join(src, "scene-data.json"), "utf8"));
if ((scene.formatVersion ?? 1) < 2) {
  console.error("scene-data.json é do formato antigo. Baixe a página de novo no Cenário Studio atualizado.");
  process.exit(1);
}

mkdirSync(dest, { recursive: true });
// troca tudo que o export gera; mantém o resto da pasta intacto
for (const old of ["assets", "index.html", "styles.css", "style.css", "viewer.js", "engine.js", "connector.js", "scene-engine.json", "scene-data.json", "README.md"]) {
  rmSync(join(dest, old), { recursive: true, force: true });
}
for (const name of ["assets", "index.html", "styles.css", "viewer.js", "engine.js", "connector.js", "scene-engine.json", "scene-data.json", "README.md"]) {
  if (existsSync(join(src, name))) cpSync(join(src, name), join(dest, name), { recursive: true });
}
console.log(`Cenário "${scene.name}" instalado em public/cenario (${scene.layers.length} camadas).\n`);
const check = spawnSync(process.execPath, [join(root, "scripts", "cenario-check.mjs")], { stdio: "inherit" });
process.exit(check.status ?? 1);
