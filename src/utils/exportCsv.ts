import type { SpectraReport } from "../orchestrator/spectra.js";
import type { Bloque } from "../types.js";

/** Escapa una celda según RFC 4180 (comillas dobles, separador coma). */
export function celdaCsv(valor: string): string {
  const limpio = valor.replace(/\r?\n/g, " ");
  return /[",]/.test(limpio) ? `"${limpio.replace(/"/g, '""')}"` : limpio;
}

/** Une columnas y filas de un bloque tabla en CSV con cabecera. */
export function tablaACsv(columnas: readonly string[], filas: readonly (readonly string[])[]): string {
  const lineas = [columnas.map(celdaCsv).join(",")];
  for (const fila of filas) lineas.push(fila.map(celdaCsv).join(","));
  return lineas.join("\n") + "\n";
}

export interface CsvTabla {
  /** Título de la tabla de origen (p. ej. "Casos de regresión"). */
  titulo: string;
  csv: string;
}

/** Tablas de casos o escenarios del reporte, cada una como CSV propio (las cabeceras difieren). */
export function casosCsv(report: SpectraReport): CsvTabla[] {
  const bloques: Bloque[] = report.agentes.flatMap((a) => a.bloques);
  return bloques
    .filter((b): b is Extract<Bloque, { tipo: "tabla" }> => b.tipo === "tabla")
    .filter((b) => /casos|escenarios/i.test(b.titulo) && b.filas.length > 0)
    .map((b) => ({ titulo: b.titulo, csv: tablaACsv(b.columnas, b.filas) }));
}

/** Nombre de archivo seguro a partir del título de la tabla. */
export function slugTitulo(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
