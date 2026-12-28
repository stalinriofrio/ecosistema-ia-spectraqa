import { loadSkill } from "./skills.js";

export const RUTA_MAPA = "test-plan/mapa-modulos.md";

export interface ModuloMapa {
  modulo: string;
  rutas: string[];
  flujos: string;
  critico: boolean;
  motivo: string;
}

/** Lee la tabla del mapa (contrato en mapa-modulos.md). Ignora encabezado, separador y filas mal formadas. */
export function parsearMapa(markdown: string): ModuloMapa[] {
  const modulos: ModuloMapa[] = [];
  for (const linea of markdown.split("\n")) {
    if (!linea.startsWith("|")) continue;
    const celdas = linea.split("|").slice(1, -1).map((c) => c.trim());
    if (celdas.length < 5 || celdas[0] === "Módulo" || /^-+$/.test(celdas[0] ?? "")) continue;
    const [modulo, rutasCelda, flujos, critico, motivo] = celdas as [string, string, string, string, string];
    modulos.push({
      modulo,
      rutas: [...rutasCelda.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? "").filter(Boolean),
      flujos,
      critico: critico.toLowerCase() === "sí" || critico.toLowerCase() === "si",
      motivo,
    });
  }
  return modulos;
}

export async function cargarMapa(): Promise<ModuloMapa[]> {
  const skill = await loadSkill(RUTA_MAPA);
  return parsearMapa(skill.contenido);
}

/** Módulo que cubre una ruta: coincidencia exacta o prefijo de directorio (ruta terminada en `/`). */
export function moduloDeArchivo(ruta: string, mapa: ModuloMapa[]): ModuloMapa | null {
  for (const m of mapa) {
    for (const r of m.rutas) {
      if (r.endsWith("/") ? ruta.startsWith(r) : ruta === r) return m;
    }
  }
  return null;
}
