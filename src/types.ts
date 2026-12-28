import { z } from "zod";

/** Modos de ejecución de Spectra. Cada uno activa un subconjunto de MCP y agentes. */
export const ModeSchema = z.enum(["pre-dev", "discovery", "desk-check", "post-dev"]);
export type Mode = z.infer<typeof ModeSchema>;

/** Hallazgo individual. `warning` nunca bloquea por sí solo; `critical` es el único que puede dar FAIL. */
export const FindingSchema = z.object({
  id: z.string(),
  severity: z.enum(["critical", "warning", "info"]),
  category: z.string(),
  titulo: z.string(),
  riesgo: z.string(),
  preguntas: z.array(z.string()),
  propuestasSalida: z.array(z.string()),
  destinatario: z.enum(["DEV", "PO", "STAKEHOLDER", "QA"]),
});
export type Finding = z.infer<typeof FindingSchema>;

/** Bloques de contenido que el formatter sabe imprimir sin conocer la lógica del agente. */
export const BloqueSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("lista"), titulo: z.string(), items: z.array(z.string()) }),
  z.object({
    tipo: z.literal("tabla"),
    titulo: z.string(),
    columnas: z.array(z.string()),
    filas: z.array(z.array(z.string())),
  }),
  z.object({ tipo: z.literal("texto"), titulo: z.string(), texto: z.string() }),
]);
export type Bloque = z.infer<typeof BloqueSchema>;

/** Contrato de salida de todo agente. Se valida con zod antes de entrar al Quality Gate. */
export const AgentResultSchema = z.object({
  agente: z.string(),
  skillsLeidas: z.array(z.string()),
  findings: z.array(FindingSchema),
  bloques: z.array(BloqueSchema),
});
export type AgentResult = z.infer<typeof AgentResultSchema>;
