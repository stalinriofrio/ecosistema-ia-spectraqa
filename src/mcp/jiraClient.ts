/**
 * Cliente Jira (MCP). Jira Cloud REST API v3 con Basic auth (email:API token).
 * Si USE_MOCK_DATA=true o faltan JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN, usa datos mock.
 */
import { avisoMock, jiraConfigurada, usarMockDatos } from "../utils/config.js";

export interface HistoriaUsuario {
  id: string;
  titulo: string;
  descripcion: string;
  criteriosAceptacion: string[];
  dependencias: string[];
  flujosCriticos: string[];
  figmaFrameUrl: string | null;
  estado: string;
  etiquetas: string[];
  tipo: string;
}

export interface JiraClient {
  getHistoria(id: string): Promise<HistoriaUsuario>;
  /** Publica un comentario en la HU. Solo se invoca con `--publish`. */
  postComment(huId: string, markdownBody: string): Promise<void>;
}

const MOCK_HISTORIAS: Record<string, HistoriaUsuario> = {
  "HU-452": {
    id: "HU-452",
    titulo: "Recuperación de contraseña por correo",
    descripcion:
      "Como cliente quiero recuperar mi contraseña desde mi correo para no depender de soporte técnico. " +
      "Se sugiere guardar el token en la tabla reset_tokens.",
    criteriosAceptacion: [
      "Dado un usuario registrado, Cuando solicita recuperar su contraseña, Entonces recibe un correo con un enlace.",
      "El enlace de recuperación expira a los 30 minutos.",
      "La nueva contraseña debe ser rápida de definir y fácil de recordar.",
      "Dado un enlace vencido, Cuando el usuario lo abre, Entonces ve el mensaje de expiración y no puede cambiar la contraseña.",
      "Dado un correo no registrado, Cuando se solicita la recuperación, Entonces se muestra el mismo mensaje genérico que para un correo registrado.",
    ],
    dependencias: ["HU-410 (servicio de correo transaccional)"],
    flujosCriticos: ["Autenticación", "Datos personales"],
    figmaFrameUrl: "https://www.figma.com/file/MOCK-FILE/HU-452?node-id=1-2",
    estado: "Por hacer",
    etiquetas: ["auth", "flujo:critico"],
    tipo: "Historia",
  },
};

export class MockJiraClient implements JiraClient {
  async getHistoria(id: string): Promise<HistoriaUsuario> {
    const historia = MOCK_HISTORIAS[id.toUpperCase()];
    if (!historia) {
      throw new Error(`HU no encontrada en datos mock: ${id}`);
    }
    return historia;
  }

  async postComment(huId: string, markdownBody: string): Promise<void> {
    console.log(`[mock] Publicación simulada en ${huId}: ${markdownBody.length} caracteres. No se envió nada a Jira.`);
  }
}

/** Cliente real. Lanza error ante cualquier respuesta no OK; nunca imprime el token. */
export class JiraCloudClient implements JiraClient {
  private readonly base: string;
  private readonly authHeader: string;

  constructor(baseUrl: string, email: string, token: string) {
    this.base = baseUrl.replace(/\/+$/, "");
    this.authHeader = `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`;
  }

  async getHistoria(id: string): Promise<HistoriaUsuario> {
    const clave = encodeURIComponent(id.toUpperCase());
    const issue = (await this.request(
      `/rest/api/3/issue/${clave}?fields=summary,description,status,labels,issuetype`,
    )) as JiraIssue;
    const comentarios = (await this.request(`/rest/api/3/issue/${clave}/comment`)) as { comments?: { body: unknown }[] };

    const f = issue.fields ?? {};
    const descripcion = adfToText(f.description);
    const textoComentarios = (comentarios.comments ?? []).map((c) => adfToText(c.body)).join("\n");
    const figma = buscarFigma(`${descripcion}\n${textoComentarios}`);

    return {
      id: issue.key,
      titulo: f.summary ?? "",
      descripcion,
      criteriosAceptacion: extraerCriterios(descripcion),
      dependencias: extraerDependencias(descripcion),
      flujosCriticos: (f.labels ?? []).filter((l) => l.startsWith("flujo:")).map((l) => l.slice("flujo:".length)),
      figmaFrameUrl: figma,
      estado: f.status?.name ?? "",
      etiquetas: f.labels ?? [],
      tipo: f.issuetype?.name ?? "",
    };
  }

  async postComment(huId: string, markdownBody: string): Promise<void> {
    const clave = encodeURIComponent(huId.toUpperCase());
    await this.request(`/rest/api/3/issue/${clave}/comment`, {
      method: "POST",
      body: JSON.stringify({ body: textToAdf(markdownBody) }),
    });
  }

  private async request(ruta: string, init: { method?: string; body?: string } = {}): Promise<unknown> {
    const res = await fetch(`${this.base}${ruta}`, {
      method: init.method ?? "GET",
      signal: AbortSignal.timeout(30_000),
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: this.authHeader },
      ...(init.body !== undefined ? { body: init.body } : {}),
    });
    if (!res.ok) {
      const cuerpo = (await res.text()).slice(0, 200);
      throw new Error(`Jira respondió HTTP ${res.status} en ${ruta.split("?")[0]}: ${cuerpo}`);
    }
    return res.status === 204 ? null : res.json();
  }
}

interface JiraIssue {
  key: string;
  fields?: {
    summary?: string;
    description?: unknown;
    labels?: string[];
    status?: { name?: string };
    issuetype?: { name?: string };
  };
}

export function createJiraClient(): JiraClient {
  if (usarMockDatos() || !jiraConfigurada()) {
    avisoMock("Jira", usarMockDatos() ? "USE_MOCK_DATA=true" : "faltan JIRA_* en .env");
    return new MockJiraClient();
  }
  return new JiraCloudClient(
    process.env["JIRA_BASE_URL"] ?? "",
    process.env["JIRA_EMAIL"] ?? "",
    process.env["JIRA_API_TOKEN"] ?? "",
  );
}

// ---------- Utilidades de texto ----------

/** Convierte ADF (Atlassian Document Format) a texto plano/Markdown simple. */
export function adfToText(node: unknown): string {
  if (node === null || node === undefined) return "";
  if (typeof node === "string") return node;
  const n = node as { type?: string; text?: string; content?: unknown[]; marks?: { type: string; attrs?: { href?: string } }[]; attrs?: Record<string, unknown> };

  if (n.type === "text") {
    const enlace = n.marks?.find((m) => m.type === "link")?.attrs?.href;
    return enlace ? `${n.text ?? ""} (${enlace})` : (n.text ?? "");
  }
  if (n.type === "hardBreak") return "\n";
  if (n.type === "mention") return `@${String(n.attrs?.["text"] ?? "")}`;
  if (n.type === "inlineCard") return String(n.attrs?.["url"] ?? "");

  const hijos = (n.content ?? []).map((c) => adfToText(c));
  switch (n.type) {
    case "listItem":
      return `- ${hijos.join("").trim()}\n`;
    case "bulletList":
    case "orderedList":
      return hijos.join("");
    case "heading":
      return `${hijos.join("").trim()}\n\n`;
    case "paragraph":
      return `${hijos.join("")}\n\n`;
    default:
      return hijos.join("");
  }
}

/** Convierte texto/Markdown simple a un documento ADF de un párrafo por línea. */
export function textToAdf(texto: string): unknown {
  const parrafos = texto
    .split("\n")
    .filter((linea) => linea.trim() !== "")
    .map((linea) => ({ type: "paragraph", content: [{ type: "text", text: linea }] }));
  return { type: "doc", version: 1, content: parrafos.length ? parrafos : [{ type: "paragraph", content: [] }] };
}

/** Criterios: líneas con viñeta o numeradas bajo un encabezado "criterios de aceptación". */
export function extraerCriterios(descripcion: string): string[] {
  const lineas = descripcion.split("\n");
  const inicio = lineas.findIndex((l) => /criterios?\s+de\s+aceptaci[oó]n/i.test(l));
  if (inicio === -1) return [];
  const criterios: string[] = [];
  for (const linea of lineas.slice(inicio + 1)) {
    const m = linea.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (m && m[1]) criterios.push(m[1].trim());
    else if (linea.trim() !== "" && criterios.length > 0) break;
  }
  return criterios;
}

/** Dependencias: IDs de HU mencionados en líneas que hablan de dependencia. */
export function extraerDependencias(descripcion: string): string[] {
  const ids = new Set<string>();
  for (const linea of descripcion.split("\n")) {
    if (!/depend/i.test(linea)) continue;
    for (const m of linea.matchAll(/\b[A-Z][A-Z0-9]+-\d+\b/g)) ids.add(m[0]);
  }
  return [...ids];
}

export function buscarFigma(texto: string): string | null {
  const m = texto.match(/https?:\/\/(?:www\.)?figma\.com\/[^\s)"'<>\]]+/);
  return m ? m[0] : null;
}
