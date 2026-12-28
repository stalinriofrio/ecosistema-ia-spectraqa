import type { SpectraReport } from "../orchestrator/spectra.js";
import type { Bloque, Finding } from "../types.js";
import { origenesMock } from "./config.js";
import { renderFlujoMarkdown } from "./flujo.js";

const ICONO: Record<string, string> = { PASS: "✅", WARN: "⚠️", FAIL: "❌" };

/** Imprime el reporte Markdown completo en consola. */
export function printReport(report: SpectraReport): void {
  console.log(renderReport(report));
}

export function renderReport(report: SpectraReport): string {
  const lineas: string[] = [];
  const g = report.gate;

  lineas.push(`# Spectra — modo \`${report.modo}\``);
  lineas.push("");
  if (report.hu) lineas.push(`- **HU:** ${report.hu.id} — ${report.hu.titulo}`);
  if (report.diff) lineas.push(`- **Rama:** \`${report.diff.rama}\`${report.diff.pr !== null ? ` · **PR:** #${report.diff.pr}` : ""}`);
  lineas.push(`- **MCP usados:** ${report.mcpUsados.join(", ")}`);
  lineas.push(`- **Agentes:** ${report.agentes.map((a) => a.agente).join(", ")}`);
  lineas.push("");

  lineas.push("## Quality Gate");
  lineas.push("");
  const degradado = g.degradadoDesdeFail ? " _(FAIL degradado a WARN por `warn-only`)_" : "";
  lineas.push(`**${ICONO[g.status] ?? ""} ${g.status}**${degradado} · modo: \`${g.mode}\` · críticos: ${g.criticos} · advertencias: ${g.advertencias}`);
  lineas.push("");

  lineas.push(...renderFlujoMarkdown(report));

  if (report.reauditoria) {
    const r = report.reauditoria;
    lineas.push("## Re-auditoría");
    lineas.push("");
    lineas.push(`- **Ejecución:** ${r.ejecucion} · clave: \`${r.clave}\``);
    lineas.push(`- **Nuevos:** ${r.nuevos.length ? r.nuevos.map((h) => `\`${h}\``).join(", ") : "ninguno"}`);
    lineas.push(`- **Resueltos desde la última ejecución:** ${r.resueltos.length ? r.resueltos.map((h) => `\`${h}\``).join(", ") : "ninguno"}`);
    lineas.push(`- **Persistentes:** ${r.persistentes}`);
    lineas.push("");
  }

  const hallazgos = report.agentes.flatMap((a) => a.findings);
  if (hallazgos.length > 0) {
    lineas.push("## Hallazgos");
    lineas.push("");
    hallazgos.forEach((f) => lineas.push(...renderFinding(f)));
  }

  if (report.certificacion) {
    lineas.push("# Plan de Certificación QA");
    lineas.push("");
    for (const bloque of report.certificacion) {
      lineas.push(...renderBloque(bloque));
    }
  }

  lineas.push("# Detalle por agente");
  lineas.push("");
  for (const agente of report.agentes) {
    for (const bloque of agente.bloques) {
      lineas.push(...renderBloque(bloque));
    }
  }

  const mocks = origenesMock();
  if (mocks.length > 0) {
    lineas.push("---");
    lineas.push(`_Datos mock en: ${mocks.join(", ")}. Esos datos no vienen del servicio real._`);
  }
  return lineas.join("\n");
}

function renderFinding(f: Finding): string[] {
  const sev = f.severity === "critical" ? "CRÍTICO" : f.severity === "warning" ? "WARNING" : "INFO";
  const out = [`### [${sev}] ${f.titulo}`, "", `- **Riesgo:** ${f.riesgo}`, `- **Mesa con:** ${f.destinatario}`];
  if (f.preguntas.length) out.push(`- **Preguntas:**`, ...f.preguntas.map((p) => `  - ${p}`));
  if (f.propuestasSalida.length) out.push(`- **Propuestas de salida:**`, ...f.propuestasSalida.map((p) => `  - ${p}`));
  out.push("");
  return out;
}

function renderBloque(b: Bloque): string[] {
  const out = [`## ${b.titulo}`, ""];
  if (b.tipo === "texto") {
    out.push(b.texto, "");
  } else if (b.tipo === "lista") {
    out.push(...b.items.map((i) => `- ${i}`), "");
  } else {
    out.push(`| ${b.columnas.join(" | ")} |`, `| ${b.columnas.map(() => "---").join(" | ")} |`);
    out.push(...b.filas.map((fila) => `| ${fila.join(" | ")} |`), "");
  }
  return out;
}
