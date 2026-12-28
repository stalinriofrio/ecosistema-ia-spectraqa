import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Carpeta `skills/` en la raíz del proyecto (src/utils -> ../../skills). */
const SKILLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "skills");

export interface SkillDocument {
  ruta: string;
  contenido: string;
}

/**
 * Lee una skill Markdown en tiempo de ejecución.
 * @param relativa ruta relativa a `skills/`, ej. "risks/invest-audit.md"
 */
export async function loadSkill(relativa: string): Promise<SkillDocument> {
  const absoluta = path.resolve(SKILLS_DIR, relativa);
  if (!absoluta.startsWith(SKILLS_DIR + path.sep)) {
    throw new Error(`Ruta de skill fuera de skills/: ${relativa}`);
  }
  const contenido = await readFile(absoluta, "utf8");
  return { ruta: relativa, contenido };
}
