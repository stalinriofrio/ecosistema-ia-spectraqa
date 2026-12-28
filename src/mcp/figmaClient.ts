/**
 * Cliente Figma (MCP). Lee frames con la API REST de Figma usando FIGMA_TOKEN.
 * Si USE_MOCK_DATA=true o falta FIGMA_TOKEN, usa datos mock.
 */
import { avisoMock, usarMockDatos } from "../utils/config.js";

export interface FigmaFrame {
  nombre: string;
  url: string;
  /** Estados de UI que el diseño define explícitamente (vacío, carga, error...). */
  estadosDefinidos: string[];
}

export interface FigmaClient {
  getFrame(url: string): Promise<FigmaFrame | null>;
}

/** Palabras que, en nombres de frames o capas de Figma, indican un estado de UI. */
const PATRON_ESTADO = /vac[ií]o|empty|carga|loading|error|[eé]xito|success|sin[ -]permisos|forbidden|enlace|formulario|expir/i;
const MAX_PROFUNDIDAD = 4;
const MAX_ESTADOS = 30;

export class MockFigmaClient implements FigmaClient {
  async getFrame(url: string): Promise<FigmaFrame | null> {
    if (!url) return null;
    return {
      nombre: "HU-452 / Restablecer contraseña",
      url,
      estadosDefinidos: ["formulario", "enlace-enviado", "enlace-vencido"],
    };
  }
}

interface NodoFigma {
  name?: string;
  type?: string;
  children?: NodoFigma[];
}

/** Extrae file key y node-id de URLs `figma.com/design/<key>/...?node-id=1-2`. */
export function parsearUrlFigma(url: string): { fileKey: string; nodeId: string | null } {
  const m = url.match(/figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]+)/);
  if (!m || !m[1]) throw new Error(`URL de Figma no reconocida: ${url}`);
  const nodeParam = new URL(url).searchParams.get("node-id");
  return { fileKey: m[1], nodeId: nodeParam ? nodeParam.replace(/-/g, ":") : null };
}

/** Recorre el árbol del nodo y junta nombres de frames/capas que parecen estados de UI. */
export function extraerEstados(nodo: NodoFigma, profundidad = 0, salida: Set<string> = new Set()): Set<string> {
  if (profundidad > MAX_PROFUNDIDAD || salida.size >= MAX_ESTADOS) return salida;
  if (nodo.name && PATRON_ESTADO.test(nodo.name)) salida.add(nodo.name.trim());
  for (const hijo of nodo.children ?? []) extraerEstados(hijo, profundidad + 1, salida);
  return salida;
}

export class FigmaRestClient implements FigmaClient {
  constructor(private readonly token: string) {}

  async getFrame(url: string): Promise<FigmaFrame | null> {
    const { fileKey, nodeId } = parsearUrlFigma(url);
    const ids = nodeId ?? "0:1";
    const res = await fetch(`https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(ids)}`, {
      signal: AbortSignal.timeout(30_000),
      headers: { "X-Figma-Token": this.token },
    });
    if (!res.ok) {
      const cuerpo = (await res.text()).slice(0, 200);
      throw new Error(`Figma respondió HTTP ${res.status}: ${cuerpo}`);
    }
    const json = (await res.json()) as { nodes: Record<string, { document?: NodoFigma }> };
    const documento = Object.values(json.nodes)[0]?.document;
    if (!documento) return null;
    return {
      nombre: documento.name ?? "(sin nombre)",
      url,
      estadosDefinidos: [...extraerEstados(documento)],
    };
  }
}

export function createFigmaClient(): FigmaClient {
  const token = (process.env["FIGMA_TOKEN"] ?? "").trim();
  if (usarMockDatos() || token === "") {
    avisoMock("Figma", usarMockDatos() ? "USE_MOCK_DATA=true" : "falta FIGMA_TOKEN en .env");
    return new MockFigmaClient();
  }
  return new FigmaRestClient(token);
}
