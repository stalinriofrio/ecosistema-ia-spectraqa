import { createFigmaClient, type FigmaFrame } from "../mcp/figmaClient.js";
import { createGithubClient, type DiffInfo } from "../mcp/githubClient.js";
import { createJiraClient, type HistoriaUsuario } from "../mcp/jiraClient.js";
import { runBackendAgent } from "../agents/backendAgent.js";
import { runFrontendAgent } from "../agents/frontendAgent.js";
import { runRisksAgent } from "../agents/risksAgent.js";
import { runTestPlanAgent } from "../agents/testPlanAgent.js";
import type { AgentContext } from "../agents/context.js";
import { evaluateQualityGate, resolveSpectraMode, type QualityGateResult } from "../utils/qualityGate.js";
import { runPlanCertificacion } from "../agents/planCertificacion.js";
import type { AgentResult, Bloque, Mode } from "../types.js";

export interface SpectraInput {
  mode: Mode | null;
  hu: string | null;
  branch: string | null;
  pr: number | null;
  /** URL de frame de Figma. Si falta, se usa la de la HU (si existe). */
  figma: string | null;
}

/** Comparación contra la ejecución anterior del mismo PR o rama (ver utils/memoria.ts). */
export interface ReauditoriaInfo {
  clave: string;
  ejecucion: number;
  nuevos: string[];
  resueltos: string[];
  persistentes: number;
}

export interface SpectraReport {
  modo: Mode;
  hu: HistoriaUsuario | null;
  diff: DiffInfo | null;
  figma: FigmaFrame | null;
  mcpUsados: string[];
  /** MCP que el modo enruta pero no se usaron, con el motivo. */
  mcpOmitidos: { nombre: string; motivo: string }[];
  agentes: AgentResult[];
  gate: QualityGateResult;
  reauditoria: ReauditoriaInfo | null;
  /** Plan de Certificación QA (12 secciones) para desk-check y post-dev; null en otros modos. */
  certificacion: Bloque[] | null;
}

type McpName = "jira" | "github" | "figma";
type AgentName = "risks" | "testPlan" | "frontend" | "backend";
/** "pr|branch": al menos uno de los dos. */
type Requisito = "hu" | "branch" | "pr" | "pr|branch";

/** Tabla de enrutamiento según el HTML de flujos: qué MCP y agentes activa cada modo. Figma es condicional (hay URL). */
const ROUTES: Record<Mode, { mcp: McpName[]; agentes: AgentName[]; requiere: Requisito[] }> = {
  "pre-dev": { mcp: ["jira", "figma"], agentes: ["risks", "testPlan"], requiere: ["hu"] },
  discovery: { mcp: ["github", "figma"], agentes: ["risks", "testPlan"], requiere: ["branch"] },
  "desk-check": {
    mcp: ["jira", "github", "figma"],
    agentes: ["risks", "testPlan", "frontend", "backend"],
    requiere: ["hu", "pr|branch"],
  },
  "post-dev": {
    mcp: ["github", "jira", "figma"],
    agentes: ["risks", "testPlan", "frontend", "backend"],
    requiere: ["pr"],
  },
};

const AGENT_RUNNERS: Record<AgentName, (ctx: AgentContext) => Promise<AgentResult>> = {
  risks: runRisksAgent,
  testPlan: runTestPlanAgent,
  frontend: runFrontendAgent,
  backend: runBackendAgent,
};

/** Si no se pasa --mode, infiere el modo por los argumentos recibidos. */
export function detectMode(input: SpectraInput): Mode {
  if (input.mode) return input.mode;
  const hu = input.hu !== null;
  const pr = input.pr !== null;
  const rama = input.branch !== null;
  if (pr && !hu) return "post-dev";
  if (hu && (pr || rama)) return "desk-check";
  if (hu) return "pre-dev";
  if (rama) return "discovery";
  throw new Error("No se pudo detectar el modo. Usa --mode o combina --hu / --branch / --pr.");
}

function validarRequisitos(modo: Mode, input: SpectraInput): void {
  const faltan: string[] = [];
  for (const r of ROUTES[modo].requiere) {
    if (r === "pr|branch") {
      if (input.pr === null && !input.branch) faltan.push("--pr o --branch");
    } else if (r === "hu") {
      if (!input.hu) faltan.push("--hu");
    } else if (r === "branch") {
      if (!input.branch) faltan.push("--branch");
    } else if (input.pr === null) {
      faltan.push("--pr");
    }
  }
  if (faltan.length > 0) {
    throw new Error(`El modo "${modo}" requiere: ${faltan.join(", ")}`);
  }
}

function motivoOmision(nombre: McpName, input: SpectraInput): string {
  if (nombre === "jira") return input.hu ? "HU no encontrada" : "sin --hu";
  if (nombre === "github") return "sin PR ni rama";
  return input.figma || input.hu ? "frame de Figma no disponible" : "sin URL de frame (--figma o HU)";
}

/** Orquestador central. Solo conecta los MCP y ejecuta los agentes que el modo necesita. */
export class Spectra {
  async run(input: SpectraInput): Promise<SpectraReport> {
    const modo = detectMode(input);
    validarRequisitos(modo, input);
    const ruta = ROUTES[modo];

    const ctx: AgentContext = { modo, hu: null, diff: null, figma: null };
    const mcpUsados: string[] = [];

    if (ruta.mcp.includes("jira") && input.hu) {
      ctx.hu = await createJiraClient().getHistoria(input.hu);
      mcpUsados.push("jira");
    }
    if (ruta.mcp.includes("github") && (input.pr !== null || input.branch)) {
      const github = createGithubClient();
      ctx.diff = input.pr !== null ? await github.getPullRequest(input.pr) : await github.getBranchDiff(input.branch ?? "");
      mcpUsados.push("github");
    }
    const figmaUrl = input.figma ?? ctx.hu?.figmaFrameUrl ?? null;
    if (ruta.mcp.includes("figma") && figmaUrl) {
      ctx.figma = await createFigmaClient().getFrame(figmaUrl);
      if (ctx.figma) mcpUsados.push("figma");
    }

    const agentes: AgentResult[] = [];
    for (const nombre of ruta.agentes) {
      agentes.push(await AGENT_RUNNERS[nombre](ctx));
    }

    const hallazgos = agentes.flatMap((a) => a.findings);
    const gate = evaluateQualityGate(hallazgos, resolveSpectraMode());

    const mcpOmitidos = ruta.mcp
      .filter((nombre) => !mcpUsados.includes(nombre))
      .map((nombre) => ({ nombre, motivo: motivoOmision(nombre, input) }));

    // El Plan de Certificación solo aplica a cambios con código (PR o rama).
    const certificacion =
      (modo === "desk-check" || modo === "post-dev") && ctx.diff ? await runPlanCertificacion(ctx, agentes) : null;

    return {
      modo,
      hu: ctx.hu,
      diff: ctx.diff,
      figma: ctx.figma,
      mcpUsados,
      mcpOmitidos,
      agentes,
      gate,
      reauditoria: null,
      certificacion,
    };
  }
}
