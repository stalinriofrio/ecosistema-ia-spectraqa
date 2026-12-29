/**
 * Configuración leída desde el entorno (.env). Se evalúa en tiempo de llamada,
 * no al importar, para que `dotenv/config` ya haya cargado las variables.
 */

const avisosMostrados = new Set<string>();
const origenesEnMock = new Set<string>();

/** `USE_MOCK_DATA` por defecto es `true` (seguro): solo `false` explícito activa datos reales. */
export function usarMockDatos(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env["USE_MOCK_DATA"] ?? "true").trim().toLowerCase() !== "false";
}

export function jiraConfigurada(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["JIRA_BASE_URL", "JIRA_EMAIL", "JIRA_API_TOKEN"].every((k) => (env[k] ?? "").trim() !== "");
}

export function githubConfigurada(env: NodeJS.ProcessEnv = process.env): boolean {
  return ["GITHUB_TOKEN", "GITHUB_REPO"].every((k) => (env[k] ?? "").trim() !== "");
}

export function llmConfigurada(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env["LLM_API_KEY"] ?? "").trim() !== "";
}

/**
 * Modo del LLM (híbrido):
 * - `auto` (default): usa LLM si hay LLM_API_KEY y USE_MOCK_DATA no es `true`; si no, mock.
 * - `mock`: nunca llama al LLM, aunque haya key.
 * - `real`: exige LLM_API_KEY y llama al LLM aunque USE_MOCK_DATA sea `true`.
 */
export type ModoLLM = "auto" | "mock" | "real";

export function modoLLM(env: NodeJS.ProcessEnv = process.env): ModoLLM {
  const valor = (env["SPECTRA_LLM"] ?? "auto").trim().toLowerCase();
  if (valor === "auto" || valor === "mock" || valor === "real") return valor;
  throw new Error(`SPECTRA_LLM inválido: "${valor}". Valores: auto | mock | real`);
}

/** Aviso discreto a stderr, una sola vez por origen, para no ensuciar el reporte en stdout. */
export function avisoMock(origen: string, motivo: string): void {
  const clave = `${origen}:${motivo}`;
  if (avisosMostrados.has(clave)) return;
  avisosMostrados.add(clave);
  origenesEnMock.add(origen);
  console.warn(`[Spectra] ${origen}: usando datos mock (${motivo}).`);
}

/** Orígenes que usaron datos mock en esta ejecución (para el pie del reporte). */
export function origenesMock(): string[] {
  return [...origenesEnMock];
}
