// Verifica que o layout derivado do scene-data.json bate com o layout calibrado.
// Uso: node --experimental-strip-types scripts/verify-layout.mjs
import { readFileSync } from "node:fs";
import { deriveLayout, DEFAULT_LAYOUT, fillOrderFor } from "../src/components/cenario/layout.ts";

const scene = JSON.parse(readFileSync(new URL("../public/cenario/scene-data.json", import.meta.url)));
const d = deriveLayout(scene.layers);
let bad = 0;
const check = (name, ok, extra = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, extra); };
const near = (a, b, t) => Math.hypot(a.x - b.x, a.y - b.y) <= t;

check("assentos do sofá", d.sofaSeats.length === 6 && d.sofaSeats.every((p, i) => near(p, DEFAULT_LAYOUT.sofaSeats[i], 8)), JSON.stringify(d.sofaSeats.map((p) => [Math.round(p.x), Math.round(p.y)])));
check("entrada (spawn)", near(d.spawn, DEFAULT_LAYOUT.spawn, 8), JSON.stringify(d.spawn));
check("y da recepção", Math.abs(d.receptionY - DEFAULT_LAYOUT.receptionY) <= 8, String(d.receptionY));
check("secretária cx/y", Math.abs(d.secretary.cx - DEFAULT_LAYOUT.secretary.cx) <= 8 && Math.abs(d.secretary.y - DEFAULT_LAYOUT.secretary.y) <= 8, JSON.stringify(d.secretary));
check("mesas = calibradas", d.desks.length === 4 && d.desks.every((x, i) => near(x.agent, DEFAULT_LAYOUT.desks[i].agent, 1)));
check("ordem de ocupação 4 mesas", fillOrderFor(4).join() === "2,3,1,0", fillOrderFor(4).join());
check("ordem 1..8 mesas é permutação", [1, 2, 3, 5, 6, 8].every((n) => new Set(fillOrderFor(n)).size === n));
// cena diferente: 3 agentes novos => 3 mesas derivadas
const alt = deriveLayout([...scene.layers.filter((l) => l.category !== "agent_male_sitting"), ...[100, 600, 1100].map((x, i) => ({ ...scene.layers.find((l) => l.category === "agent_male_sitting"), worldX: x, worldY: 50, zIndex: 10 + i }))]);
check("cena nova => 3 mesas derivadas", alt.desks.length === 3 && alt.fillOrder.length === 3);
process.exit(bad ? 1 : 0);
