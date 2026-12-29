/**
 * Cliente GitHub (MCP). REST API con fetch nativo.
 * Si USE_MOCK_DATA=true o faltan GITHUB_TOKEN / GITHUB_REPO, usa datos mock.
 */
import { avisoMock, githubConfigurada, usarMockDatos } from "../utils/config.js";

export interface ArchivoCambiado {
  ruta: string;
  estado: "added" | "modified" | "removed";
  patch: string;
}

export interface DiffInfo {
  origen: "pr" | "rama";
  pr: number | null;
  titulo: string;
  descripcion: string;
  estado: string;
  /** Rama origen (head). */
  rama: string;
  /** Rama destino (base). */
  ramaBase: string;
  commits: string[];
  archivos: ArchivoCambiado[];
  /** Diff unificado completo (PR) o concatenado de patches (rama). */
  diffTexto: string;
  /** SHA del último commit del PR (head). `null` en ramas o mock. */
  headSha: string | null;
}

export type ConclusionCheck = "success" | "neutral" | "failure";

export interface GithubClient {
  getPullRequest(prNumber: number): Promise<DiffInfo>;
  getBranchDiff(branch: string, baseBranch?: string): Promise<DiffInfo>;
  /** Publica un comentario en el PR. Solo se invoca con `--publish`. */
  postPrComment(prNumber: number, markdownBody: string): Promise<void>;
  /** Crea un check run "Spectra QA" en el commit indicado. Solo se invoca con `--publish`. */
  crearCheck(headSha: string, conclusion: ConclusionCheck, titulo: string, resumen: string): Promise<void>;
}

const MOCK_ARCHIVOS: ArchivoCambiado[] = [
  {
    ruta: "src/auth/resetToken.ts",
    estado: "added",
    patch: "+export const EXPIRY_MINUTES = 30;\n+export function isExpired(createdAt: Date): boolean {}",
  },
  {
    ruta: "src/auth/resetController.ts",
    estado: "modified",
    patch: "+if (!user) return respond(200, GENERIC_MESSAGE);",
  },
  {
    ruta: "src/ui/pages/ResetPassword.tsx",
    estado: "added",
    patch: "+export function ResetPassword() { return <form />; }",
  },
  {
    ruta: "tests/auth/resetToken.test.ts",
    estado: "added",
    patch: "+it('rechaza enlaces vencidos', () => {});",
  },
];

const MOCK_COMMITS = [
  "feat(auth): token de recuperación con expiración de 30 min",
  "test(auth): casos de enlace vencido",
];

function diffMock(): string {
  return MOCK_ARCHIVOS.map((a) => `diff --git a/${a.ruta} b/${a.ruta}\n${a.patch}`).join("\n");
}

export class MockGithubClient implements GithubClient {
  async getPullRequest(prNumber: number): Promise<DiffInfo> {
    return {
      origen: "pr",
      pr: prNumber,
      titulo: "Recuperación de contraseña: expiración de enlace",
      descripcion: "Implementa expiración de 30 min para el enlace de recuperación. Relacionado con HU-452.",
      estado: "open",
      rama: "feature/HU-452-recuperacion",
      ramaBase: "qa",
      commits: MOCK_COMMITS,
      archivos: MOCK_ARCHIVOS,
      diffTexto: diffMock(),
      headSha: null,
    };
  }

  async getBranchDiff(branch: string, baseBranch = "qa"): Promise<DiffInfo> {
    return {
      origen: "rama",
      pr: null,
      titulo: "",
      descripcion: "",
      estado: "",
      rama: branch,
      ramaBase: baseBranch,
      commits: MOCK_COMMITS,
      archivos: MOCK_ARCHIVOS,
      diffTexto: diffMock(),
      headSha: null,
    };
  }

  async postPrComment(prNumber: number, markdownBody: string): Promise<void> {
    console.log(`[mock] Publicación simulada en PR #${prNumber}: ${markdownBody.length} caracteres. No se envió nada a GitHub.`);
  }

  async crearCheck(headSha: string, conclusion: ConclusionCheck): Promise<void> {
    console.log(`[mock] Check simulado en ${headSha}: ${conclusion}. No se envió nada a GitHub.`);
  }
}

interface PrJson {
  number: number;
  title: string;
  body: string | null;
  state: string;
  head: { ref: string; sha: string };
  base: { ref: string };
}

interface FileJson {
  filename: string;
  status: string;
  patch?: string;
}

interface CommitJson {
  commit: { message: string };
}

interface CompareJson {
  commits: CommitJson[];
  files?: FileJson[];
}

const MAX_PAGINAS = 10;

/** Cliente real. Nunca imprime el token ni cuerpos de respuesta completos. */
export class GithubRestClient implements GithubClient {
  private readonly owner: string;
  private readonly repo: string;

  constructor(
    private readonly token: string,
    repoCompleto: string,
  ) {
    const m = repoCompleto.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (!m || !m[1] || !m[2]) {
      throw new Error(`GITHUB_REPO inválido: "${repoCompleto}". Formato esperado: owner/repo`);
    }
    this.owner = m[1];
    this.repo = m[2];
  }

  private get prefijo(): string {
    return `/repos/${this.owner}/${this.repo}`;
  }

  async getPullRequest(prNumber: number): Promise<DiffInfo> {
    const pr = (await (await this.gh(`${this.prefijo}/pulls/${prNumber}`)).json()) as PrJson;
    const commits = (await (await this.gh(`${this.prefijo}/pulls/${prNumber}/commits?per_page=100`)).json()) as CommitJson[];
    const files = await this.paginar<FileJson>(`${this.prefijo}/pulls/${prNumber}/files`);
    const archivos = files.map(aArchivo);

    let diffTexto: string;
    try {
      diffTexto = await (await this.gh(`${this.prefijo}/pulls/${prNumber}`, "application/vnd.github.v3.diff")).text();
    } catch {
      // Diff completo no disponible (p. ej. PR muy grande): se usan los patches por archivo.
      console.warn(`[Spectra] GitHub: diff completo no disponible para PR #${prNumber}; se usan patches por archivo.`);
      diffTexto = unirPatches(archivos);
    }

    return {
      origen: "pr",
      pr: pr.number,
      titulo: pr.title,
      descripcion: pr.body ?? "",
      estado: pr.state,
      rama: pr.head.ref,
      ramaBase: pr.base.ref,
      commits: commits.map((c) => primeraLinea(c.commit.message)),
      archivos,
      diffTexto,
      headSha: pr.head.sha,
    };
  }

  async getBranchDiff(branch: string, baseBranch = "qa"): Promise<DiffInfo> {
    const cmp = (await (
      await this.gh(`${this.prefijo}/compare/${encodeURIComponent(baseBranch)}...${encodeURIComponent(branch)}`)
    ).json()) as CompareJson;
    const archivos = (cmp.files ?? []).map(aArchivo);
    return {
      origen: "rama",
      pr: null,
      titulo: "",
      descripcion: "",
      estado: "",
      rama: branch,
      ramaBase: baseBranch,
      commits: cmp.commits.map((c) => primeraLinea(c.commit.message)),
      archivos,
      diffTexto: unirPatches(archivos),
      headSha: null,
    };
  }

  async postPrComment(prNumber: number, markdownBody: string): Promise<void> {
    await this.gh(`${this.prefijo}/issues/${prNumber}/comments`, "application/vnd.github+json", {
      method: "POST",
      body: JSON.stringify({ body: markdownBody }),
    });
  }

  async crearCheck(headSha: string, conclusion: ConclusionCheck, titulo: string, resumen: string): Promise<void> {
    await this.gh(`${this.prefijo}/check-runs`, "application/vnd.github+json", {
      method: "POST",
      body: JSON.stringify({
        name: "Spectra QA",
        head_sha: headSha,
        status: "completed",
        conclusion,
        output: { title: titulo, summary: resumen.slice(0, 65000) },
      }),
    });
  }

  /** Pagina endpoints de lista (100 por página, máximo MAX_PAGINAS). */
  private async paginar<T>(ruta: string): Promise<T[]> {
    const out: T[] = [];
    for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
      const lote = (await (await this.gh(`${ruta}?per_page=100&page=${pagina}`)).json()) as T[];
      out.push(...lote);
      if (lote.length < 100) break;
    }
    return out;
  }

  private async gh(
    ruta: string,
    accept = "application/vnd.github+json",
    init: { method?: string; body?: string } = {},
  ): Promise<Response> {
    const res = await fetch(`https://api.github.com${ruta}`, {
      method: init.method ?? "GET",
      signal: AbortSignal.timeout(30_000),
      headers: {
        Accept: accept,
        Authorization: `Bearer ${this.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "spectra-qa",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(init.body !== undefined ? { body: init.body } : {}),
    });
    if (!res.ok) {
      const cuerpo = (await res.text()).slice(0, 200);
      throw new Error(`GitHub respondió HTTP ${res.status} en ${ruta.split("?")[0]}: ${cuerpo}`);
    }
    return res;
  }
}

function aArchivo(f: FileJson): ArchivoCambiado {
  const estado = f.status === "added" || f.status === "removed" ? f.status : "modified";
  return { ruta: f.filename, estado, patch: f.patch ?? "" };
}

function unirPatches(archivos: ArchivoCambiado[]): string {
  return archivos.map((a) => `diff --git a/${a.ruta} b/${a.ruta}\n${a.patch}`).join("\n");
}

function primeraLinea(texto: string): string {
  return (texto.split("\n")[0] ?? "").trim();
}

/** Recorte seguro del diff para prompts de LLM (evita pasarse de tokens). */
export function recortarParaLLM(texto: string, max = 15_000): string {
  if (texto.length <= max) return texto;
  return `${texto.slice(0, max)}\n[... diff truncado: ${texto.length - max} caracteres omitidos ...]`;
}

export function createGithubClient(): GithubClient {
  if (usarMockDatos() || !githubConfigurada()) {
    avisoMock("GitHub", usarMockDatos() ? "USE_MOCK_DATA=true" : "faltan GITHUB_* en .env");
    return new MockGithubClient();
  }
  return new GithubRestClient(process.env["GITHUB_TOKEN"] ?? "", process.env["GITHUB_REPO"] ?? "");
}
