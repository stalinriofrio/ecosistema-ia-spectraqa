import { z } from "zod";
import type { Finding } from "../types.js";
import type { AgentContext } from "./context.js";

/** Hallazgo que devuelve el LLM en agentes de revisión (frontend, backend). */
export const HallazgoLLMSchema = z.object({
  severidad: z.enum(["critical", "warning", "info"]),
  categoria: z.string(),
  elemento: z.string(),
  esperado: z.string(),
  observado: z.string(),
  preguntas: z.array(z.string()),
  propuestas: z.array(z.string()),
  destinatario: z.enum(["DEV", "PO", "STAKEHOLDER", "QA"]),
});
export type HallazgoLLM = z.infer<typeof HallazgoLLMSchema>;

/** Convierte un hallazgo del LLM al contrato Finding que consume el Quality Gate. */
export function hallazgoAFinding(prefijo: string, agente: string, h: HallazgoLLM, indice: number): Finding {
  return {
    id: `${prefijo}-${indice + 1}`,
    severity: h.severidad,
    category: `${agente.toUpperCase()}-${h.categoria}`,
    titulo: `${h.categoria}: ${h.elemento}`,
    riesgo: `Esperado: ${h.esperado}. Observado: ${h.observado}`,
    preguntas: h.preguntas,
    propuestasSalida: h.propuestas,
    destinatario: h.destinatario,
  };
}

/** Archivos que pertenecen a la capa de interfaz. */
export function esArchivoUI(ruta: string): boolean {
  return /\.(tsx|jsx|vue|svelte|html|css|scss)$/i.test(ruta) || /(^|\/)(ui|components|pages|views)\//i.test(ruta);
}

/** Archivos de prueba (unitarias, integración o E2E). */
export function esArchivoTest(ruta: string): boolean {
  return /(^|\/)(tests?|__tests__|e2e|cypress|playwright)\//i.test(ruta) || /\.(test|spec)\./i.test(ruta);
}

/**
 * Criterios de aceptación de referencia: los de la HU si existe; si no, las líneas
 * de la descripción del PR (sin viñetas). Un PR sin descripción devuelve lista vacía.
 */
export function criteriosDeContexto(ctx: AgentContext): { fuente: string; criterios: string[] } {
  if (ctx.hu) {
    return { fuente: `HU ${ctx.hu.id}`, criterios: ctx.hu.criteriosAceptacion };
  }
  // Solo viñetas o líneas con lenguaje de criterio: el resto de una descripción no es criterio.
  const descripcion = ctx.diff?.descripcion ?? "";
  const criterios = descripcion
    .split("\n")
    .filter((l) => /^\s*([-*]|\d+[.)])\s+/.test(l) || /\b(dado|cuando|entonces|debe|debería|CA-?\d)\b/i.test(l))
    .map((l) => l.replace(/^\s*([-*]|\d+[.)])\s*/, "").trim())
    .filter((l) => l.length > 0);
  return { fuente: "PR (sin HU)", criterios };
}
