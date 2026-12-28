import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ReauditoriaInfo, SpectraReport } from "../orchestrator/spectra.js";

/** Estado persistido por PR o rama entre ejecuciones (re-auditoría en cada push). */
interface MemoriaArchivo {
  clave: string;
  ejecuciones: number;
  huellas: string[];
}

/** Carpeta de memoria: `SPECTRA_MEMORIA_DIR` o `.spectra/memoria` en la carpeta de ejecución. */
function carpetaMemoria(): string {
  return (process.env["SPECTRA_MEMORIA_DIR"] ?? "").trim() || path.resolve(process.cwd(), ".spectra", "memoria");
}

/** Clave estable por PR; para desk-check sin PR, por rama. Otros modos no tienen memoria. */
export function claveReauditoria(report: SpectraReport): string | null {
  if (report.modo !== "post-dev" && report.modo !== "desk-check") return null;
  if (!report.diff) return null;
  return report.diff.pr != null ? `PR-${report.diff.pr}` : `rama-${report.diff.rama}`;
}

/**
 * Huella de un hallazgo: agente + id + severidad + título. Los ids de agentes LLM se generan
 * por posición (FE-1, BE-2...), así que el título evita confundir hallazgos distintos.
 */
export function huellas(report: SpectraReport): string[] {
  return [
    ...new Set(report.agentes.flatMap((a) => a.findings.map((f) => `${a.agente}|${f.id}|${f.severity}|${f.titulo}`))),
  ].sort();
}

/**
 * Compara el reporte actual con la ejecución anterior de la misma clave y guarda el nuevo estado.
 * Devuelve null si el modo no tiene memoria.
 */
export async function actualizarMemoria(report: SpectraReport): Promise<ReauditoriaInfo | null> {
  const clave = claveReauditoria(report);
  if (!clave) return null;

  const carpeta = carpetaMemoria();
  const archivo = path.join(carpeta, `${clave.replace(/[^\w.-]+/g, "-")}.json`);
  const previa = await leerMemoria(archivo, clave);

  const actuales = huellas(report);
  const anteriores = new Set(previa.huellas);
  const nuevos = actuales.filter((h) => !anteriores.has(h));
  const persistentes = actuales.filter((h) => anteriores.has(h)).length;
  const actualSet = new Set(actuales);
  const resueltos = previa.huellas.filter((h) => !actualSet.has(h));

  const ejecucion = previa.ejecuciones + 1;
  const guardado: MemoriaArchivo = { clave, ejecuciones: ejecucion, huellas: actuales };
  await mkdir(carpeta, { recursive: true });
  await writeFile(archivo, JSON.stringify(guardado, null, 2), "utf8");

  return { clave, ejecucion, nuevos, resueltos, persistentes };
}

async function leerMemoria(archivo: string, clave: string): Promise<MemoriaArchivo> {
  try {
    const crudo = JSON.parse(await readFile(archivo, "utf8")) as Partial<MemoriaArchivo>;
    return {
      clave,
      ejecuciones: typeof crudo.ejecuciones === "number" ? crudo.ejecuciones : 0,
      huellas: Array.isArray(crudo.huellas) ? crudo.huellas.filter((h): h is string => typeof h === "string") : [],
    };
  } catch {
    return { clave, ejecuciones: 0, huellas: [] };
  }
}
