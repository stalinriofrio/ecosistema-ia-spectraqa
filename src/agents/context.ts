import type { DiffInfo } from "../mcp/githubClient.js";
import type { FigmaFrame } from "../mcp/figmaClient.js";
import type { HistoriaUsuario } from "../mcp/jiraClient.js";
import type { Mode } from "../types.js";

/** Datos que el orquestador entrega a cada agente. Solo incluye lo que el modo activo necesita. */
export interface AgentContext {
  modo: Mode;
  hu: HistoriaUsuario | null;
  diff: DiffInfo | null;
  figma: FigmaFrame | null;
}
