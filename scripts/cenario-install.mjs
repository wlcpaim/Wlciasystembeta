#!/usr/bin/env node
// Instala na landing o ZIP baixado do Cenário Studio ("Baixar página").
// Uso: npm run cenario:install -- ./cenario-pagina.zip   (ou a pasta já extraída)
// Resultado: troca public/cenario2 inteiro (a landing "/" carrega /cenario2/index.html) e valida.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "public", "cenario2");
const backupDir = join(root, ".cenario-backup");
const srcArg = process.argv[2];
const fail = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };
if (!srcArg) fail("Informe o ZIP baixado: npm run cenario:install -- ./cenario-pagina.zip");

let src = resolve(process.cwd(), srcArg);
if (!existsSync(src)) fail(`Não encontrei: ${src}`);

let tmp = null;
if (statSync(src).isFile()) {
  if (!/\.zip$/i.test(src)) fail("O arquivo precisa ser .zip (ou passe a pasta extraída).");
  tmp = mkdtempSync(join(tmpdir(), "cenario-"));
  const tries = [
    ["tar", ["-xf", src, "-C", tmp]], // bsdtar (macOS/Windows) lê UTF-8 certo; no Linux cai no unzip
    ["unzip", ["-q", "-o", src, "-d", tmp]],
    ["powershell", ["-NoProfile", "-Command", `Expand-Archive -Force -LiteralPath '${src}' -DestinationPath '${tmp}'`]],
  ];
  const ok = tries.some(([cmd, args]) => { const r = spawnSync(cmd, args, { stdio: "ignore", env: { ...process.env, LC_ALL: "C.UTF-8" } }); return !r.error && r.status === 0; });
  if (!ok) fail("Não consegui abrir o ZIP (precisa de unzip, tar ou PowerShell). Extraia manualmente e passe a pasta.");
  src = tmp;
}

// o ZIP pode trazer tudo dentro de uma subpasta
function findRoot(dir, depth = 0) {
  if (existsSync(join(dir, "scene-data.json"))) return dir;
  if (depth >= 2) return null;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { const r = findRoot(p, depth + 1); if (r) return r; }
  }
  return null;
}
const pack = findRoot(src);
if (!pack) fail("scene-data.json não encontrado. Use o ZIP gerado em \"Baixar página\" do Cenário Studio.");

const need = ["index.html", "scene-data.json", "assets", "styles.css", "landing.css", "viewer.js", "engine.js", "connector.js", "behavior.js", "landing.js"];
const lacking = need.filter((n) => !existsSync(join(pack, n)));
if (lacking.length) fail(`Pacote incompleto. Faltando: ${lacking.join(", ")}. Baixe de novo no Cenário Studio atualizado.`);

const scene = JSON.parse(readFileSync(join(pack, "scene-data.json"), "utf8"));
if ((scene.formatVersion ?? 1) < 2) fail("scene-data.json é do formato antigo. Baixe a página de novo no Cenário Studio atualizado.");

// backup fora de public/ (para não ir no deploy) e troca completa
if (existsSync(dest)) {
  rmSync(backupDir, { recursive: true, force: true });
  mkdirSync(backupDir, { recursive: true });
  cpSync(dest, join(backupDir, "cenario2"), { recursive: true });
  rmSync(dest, { recursive: true, force: true });
}
mkdirSync(dest, { recursive: true });
cpSync(pack, dest, { recursive: true });
if (tmp) rmSync(tmp, { recursive: true, force: true });

console.log(`✓ Cenário "${scene.name}" instalado em public/cenario2 (${scene.layers.length} camadas). Backup anterior em .cenario-backup/\n`);
const check = spawnSync(process.execPath, [join(root, "scripts", "cenario-check.mjs")], { stdio: "inherit" });
if (check.status === 0) console.log("\nPróximo passo: npm run deploy");
process.exit(check.status ?? 1);
