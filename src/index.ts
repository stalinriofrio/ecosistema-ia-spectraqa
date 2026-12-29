import "dotenv/config";
import path from "node:path";
import { writeFile } from "node:fs/promises";
import { z } from "zod";
import { Spectra, detectMode, type SpectraInput, type SpectraReport } from "./orchestrator/spectra.js";
import { createJiraClient } from "./mcp/jiraClient.js";
import { createGithubClient } from "./mcp/githubClient.js";
import { ModeSchema } from "./types.js";
import { exitCodeFor } from "./utils/qualityGate.js";
import { printReport, renderReport } from "./utils/formatter.js";
import { actualizarMemoria } from "./utils/memoria.js";
import { renderFlujoHtml } from "./utils/flujo.js";
import { redactarSecretos } from "./utils/redactar.js";
import { casosCsv, slugTitulo } from "./utils/exportCsv.js";
import type { ConclusionCheck } from "./mcp/githubClient.js";
import type { GateStatus } from "./utils/qualityGate.js";

const USO = `Uso:
  npm run dev -- --mode <pre-dev|discovery|desk-check|post-dev> [--hu HU-452] [--branch <rama>] [--pr <número>] [--figma <url>] [--publish]

Ejemplos:
  npm run dev -- --mode pre-dev --hu HU-452
  npm run dev -- --mode pre-dev --hu HU-452 --publish   (comenta en la HU; solo pre-dev)
  npm run dev -- --mode discovery --branch feature/HU-452-recuperacion --figma https://www.figma.com/design/<key>/...?node-id=1-2
  npm run dev -- --mode desk-check --hu HU-452 --pr 118
  npm run dev -- --mode post-dev --pr 118 [--publish]   (comenta en el PR)
  npm run dev -- --mode post-dev --hu HU-452 --pr 118`;

/** Flags sin valor. */
const FLAGS_BOOLEANOS = new Set(["publish"]);

const CliSchema = z.object({
  mode: ModeSchema.nullable(),
  hu: z.string().min(1).nullable(),
  branch: z.string().min(1).nullable(),
  pr: z.coerce.number().int().positive().nullable(),
  figma: z.string().url().nullable(),
  publish: z.boolean(),
});

/** Parser mínimo de flags `--clave valor` y `--bandera`. Sin dependencias extra. */
function parsearArgs(argv: string[]): Record<string, string> {
  const valores: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === undefined || !flag.startsWith("--")) continue;
    const clave = flag.slice(2);
    if (FLAGS_BOOLEANOS.has(clave)) {
      valores[clave] = "true";
      continue;
    }
    const valor = argv[i + 1];
    if (valor === undefined || valor.startsWith("--")) {
      throw new Error(`Falta valor para ${flag}`);
    }
    valores[clave] = valor;
    i++;
  }
  return valores;
}

/** Escribe el reporte en `reporte-<HU | PR | rama>.md` en la carpeta de ejecución. */
async function guardarReporte(reporte: SpectraReport): Promise<string> {
  const etiqueta = etiquetaReporte(reporte);
  const ruta = path.resolve(process.cwd(), `reporte-${etiqueta}.md`);
  await writeFile(ruta, redactarSecretos(renderReport(reporte)), "utf8");
  return ruta;
}

/** Diagrama HTML del recorrido por el ecosistema: `flujo-<etiqueta>.html`. */
async function guardarFlujo(reporte: SpectraReport): Promise<string> {
  const ruta = path.resolve(process.cwd(), `flujo-${etiquetaReporte(reporte)}.html`);
  await writeFile(ruta, renderFlujoHtml(reporte), "utf8");
  return ruta;
}

/** PASS → success, WARN → neutral, FAIL → failure. */
function conclusionCheck(estado: GateStatus): ConclusionCheck {
  if (estado === "PASS") return "success";
  if (estado === "WARN") return "neutral";
  return "failure";
}

function etiquetaReporte(reporte: SpectraReport): string {
  const etiqueta =
    reporte.hu?.id ?? (reporte.diff?.pr != null ? `PR-${reporte.diff.pr}` : reporte.diff?.rama ?? reporte.modo);
  return etiqueta.replace(/[^\w.-]+/g, "-");
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USO);
    return;
  }

  const flags = parsearArgs(argv);
  const parseado = CliSchema.safeParse({
    mode: flags["mode"] ?? null,
    hu: flags["hu"] ?? null,
    branch: flags["branch"] ?? null,
    pr: flags["pr"] ?? null,
    figma: flags["figma"] ?? null,
    publish: flags["publish"] === "true",
  });
  if (!parseado.success) {
    throw new Error(`Argumentos inválidos.\n${USO}`);
  }

  const { publish, ...resto } = parseado.data;
  const input: SpectraInput = resto;

  const modoDetectado = detectMode(input);
  if (publish && modoDetectado !== "pre-dev" && modoDetectado !== "post-dev") {
    throw new Error("--publish solo está permitido en --mode pre-dev (Jira) o post-dev (PR)");
  }

  const reporte = await new Spectra().run(input);
  reporte.reauditoria = await actualizarMemoria(reporte);
  printReport(reporte);

  const archivo = await guardarReporte(reporte);
  console.log(`\nReporte guardado en: ${archivo}`);
  const flujo = await guardarFlujo(reporte);
  console.log(`Recorrido del flujo (HTML): ${flujo}`);

  if (publish && reporte.modo === "pre-dev") {
    if (!reporte.hu) throw new Error("--publish requiere una HU");
    await createJiraClient().postComment(reporte.hu.id, redactarSecretos(renderReport(reporte)));
    console.log(`Reporte enviado como comentario a ${reporte.hu.id}.`);
  }
  for (const tabla of casosCsv(reporte)) {
    const rutaCsv = path.resolve(process.cwd(), `casos-${etiquetaReporte(reporte)}-${slugTitulo(tabla.titulo)}.csv`);
    await writeFile(rutaCsv, redactarSecretos(tabla.csv), "utf8");
    console.log(`Casos (CSV): ${rutaCsv}`);
  }

  if (publish && reporte.modo === "post-dev") {
    if (reporte.diff?.pr == null) throw new Error("--publish requiere un PR");
    const github = createGithubClient();
    await github.postPrComment(reporte.diff.pr, redactarSecretos(renderReport(reporte)));
    console.log(`Reporte enviado como comentario al PR #${reporte.diff.pr}.`);
    if (reporte.diff.headSha) {
      await github.crearCheck(reporte.diff.headSha, conclusionCheck(reporte.gate.status), `Spectra QA: ${reporte.gate.status}`, redactarSecretos(renderReport(reporte)));
      console.log(`Check "Spectra QA" publicado en ${reporte.diff.headSha.slice(0, 7)}.`);
    }
  }

  console.log(`\nVeredicto Quality Gate: ${reporte.gate.status} (SPECTRA_MODE=${reporte.gate.mode})`);

  process.exitCode = exitCodeFor(reporte.gate);
}

main().catch((error: unknown) => {
  const mensaje = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${mensaje}`);
  process.exitCode = 1;
});
