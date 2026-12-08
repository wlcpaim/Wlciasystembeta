// Remove rotas antigas que conflitam (ZIP/upload não apaga arquivos antigos do repositório).
import { rmSync, existsSync } from "node:fs";
for (const p of ["src/app/(app)/dashboard"]) {
  if (existsSync(p)) { rmSync(p, { recursive: true, force: true }); console.log("removido:", p); }
}
