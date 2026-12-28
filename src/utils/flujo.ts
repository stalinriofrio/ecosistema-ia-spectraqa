import type { SpectraReport } from "../orchestrator/spectra.js";
import { origenesMock } from "./config.js";

const ETIQUETA_AGENTE: Record<string, string> = {
  risks: "Riesgos",
  testPlan: "Test Plan",
  frontend: "Frontend",
  backend: "Backend",
};

/** Texto seguro para etiquetas Mermaid y celdas Markdown. */
function limpia(texto: string): string {
  return texto.replace(/["<>\r\n]/g, " ").replace(/&/g, "y").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
}

function nombreSkill(ruta: string): string {
  return ruta.split("/").pop()?.replace(/\.md$/, "") ?? ruta;
}

/** "2 warning, 1 info" a partir de la lista de severidades. */
function contarSeveridades(severidades: string[]): string {
  const cuenta = new Map<string, number>();
  for (const s of severidades) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
  return [...cuenta.entries()].map(([s, n]) => `${n} ${s}`).join(", ");
}

function esMock(origen: string): boolean {
  return origenesMock().includes(origen);
}

interface PasoFlujo {
  paso: string;
  componente: string;
  queHizo: string;
  resultado: string;
}

/** Recorrido real de la ejecución, paso a paso (usado en la tabla y en el diagrama). */
export function pasosFlujo(report: SpectraReport): PasoFlujo[] {
  const pasos: PasoFlujo[] = [];
  const hallazgos = report.agentes.reduce((n, a) => n + a.findings.length, 0);

  pasos.push({
    paso: "1",
    componente: "Trigger",
    queHizo: `Modo \`${report.modo}\`${report.diff?.pr != null ? ` sobre PR #${report.diff.pr}` : report.diff ? ` sobre rama ${report.diff.rama}` : ""}${report.hu ? ` con ${report.hu.id}` : ""}`,
    resultado: "Ejecución iniciada",
  });
  pasos.push({
    paso: "2",
    componente: "Capa MCP",
    queHizo: report.mcpUsados.length ? `Usó: ${report.mcpUsados.join(", ")}` : "Ningún MCP usado",
    resultado: report.mcpOmitidos.length
      ? `Omitidos: ${report.mcpOmitidos.map((m) => `${m.nombre} (${m.motivo})`).join("; ")}`
      : "Ninguno omitido",
  });
  pasos.push({
    paso: "3",
    componente: "Orquestador (Spectra)",
    queHizo: `Enrutó ${report.agentes.length} agentes`,
    resultado: report.agentes.map((a) => ETIQUETA_AGENTE[a.agente] ?? a.agente).join(", "),
  });
  for (const agente of report.agentes) {
    const skills = agente.skillsLeidas.length ? agente.skillsLeidas.map(nombreSkill).join(", ") : "sin skills";
    pasos.push({
      paso: "4",
      componente: `Agente ${ETIQUETA_AGENTE[agente.agente] ?? agente.agente}${esMock(agente.agente) ? " (mock)" : ""}`,
      queHizo: `Skills: ${skills}`,
      resultado: `${agente.findings.length} hallazgos${agente.findings.length ? ` (${contarSeveridades(agente.findings.map((f) => f.severity))})` : ""}`,
    });
  }
  pasos.push({
    paso: "5",
    componente: "Quality Gate",
    queHizo: `${hallazgos} hallazgos evaluados en modo \`${report.gate.mode}\``,
    resultado: `${report.gate.status}${report.gate.degradadoDesdeFail ? " (FAIL degradado)" : ""}`,
  });
  if (report.reauditoria) {
    const r = report.reauditoria;
    pasos.push({
      paso: "6",
      componente: "Memoria de re-auditoría",
      queHizo: `Comparó con la ejecución anterior de \`${r.clave}\``,
      resultado: `Ejecución ${r.ejecucion}: ${r.nuevos.length} nuevos, ${r.resueltos.length} resueltos, ${r.persistentes} persistentes`,
    });
  }
  return pasos;
}

/** Diagrama Mermaid del camino tomado: verde = usado, gris punteado = omitido, amarillo = mock/warning, rojo = fail. */
export function diagramaMermaid(report: SpectraReport): string {
  const lineas: string[] = ["flowchart LR"];
  const aristas: string[] = [];
  const clases: string[] = [
    "classDef ok fill:#0f3d2e,stroke:#10b981,color:#d1fae5",
    "classDef skip fill:#1e2230,stroke:#475569,color:#94a3b8,stroke-dasharray:4 3",
    "classDef warn fill:#3d3510,stroke:#eab308,color:#fef9c3",
    "classDef fail fill:#3f1717,stroke:#ef4444,color:#fecaca",
  ];

  const trigger = [
    `Trigger · ${report.modo}`,
    report.diff?.pr != null ? `PR #${report.diff.pr}` : report.diff ? `rama ${report.diff.rama}` : "",
    report.hu ? report.hu.id : "",
  ]
    .filter(Boolean)
    .join(" · ");
  lineas.push(`  T["${limpia(trigger)}"]:::ok`);

  const mcpDetalle: Record<string, string> = {
    jira: report.hu ? `HU ${report.hu.id}` : "",
    github: report.diff ? `${report.diff.archivos.length} archivos` : "",
    figma: report.figma ? `${report.figma.estadosDefinidos.length} estados` : "",
  };
  const etiquetaMcp: Record<string, string> = { jira: "Jira", github: "GitHub", figma: "Figma" };
  for (const nombre of report.mcpUsados) {
    const id = `M_${nombre}`;
    const mock = esMock(etiquetaMcp[nombre] ?? nombre) ? " (mock)" : "";
    lineas.push(`  ${id}["MCP ${etiquetaMcp[nombre] ?? nombre}${mock} · ${limpia(mcpDetalle[nombre] ?? "")}"]:::ok`);
    aristas.push(`  T --> ${id}`);
    aristas.push(`  ${id} --> S`);
  }
  for (const om of report.mcpOmitidos) {
    const id = `O_${om.nombre}`;
    lineas.push(`  ${id}["MCP ${etiquetaMcp[om.nombre] ?? om.nombre} · omitido: ${limpia(om.motivo)}"]:::skip`);
    aristas.push(`  T -.-> ${id}`);
  }

  lineas.push(`  S["Spectra · orquestador · ${report.agentes.length} agentes"]:::ok`);

  for (const agente of report.agentes) {
    const id = `A_${agente.agente}`;
    const criticos = agente.findings.some((f) => f.severity === "critical");
    const warnings = agente.findings.some((f) => f.severity === "warning");
    const clase = criticos ? "fail" : warnings ? "warn" : "ok";
    const skills = agente.skillsLeidas.map(nombreSkill).join(", ") || "sin skills";
    const mock = esMock(agente.agente) ? " (mock)" : "";
    lineas.push(
      `  ${id}["${limpia(ETIQUETA_AGENTE[agente.agente] ?? agente.agente)}${mock} · ${agente.findings.length} hallazgos · ${limpia(skills)}"]:::${clase}`,
    );
    aristas.push(`  S --> ${id}`);
    aristas.push(`  ${id} --> OUT`);
  }

  const gateClase = report.gate.status === "FAIL" ? "fail" : report.gate.status === "WARN" ? "warn" : "ok";
  const destino = report.modo === "pre-dev" ? "Jira (con --publish)" : report.modo === "post-dev" ? "PR (con --publish)" : "reporte local";
  lineas.push(`  OUT["Quality Gate ${report.gate.status}${report.gate.degradadoDesdeFail ? " (degradado)" : ""} · ${destino}"]:::${gateClase}`);

  if (report.reauditoria) {
    const r = report.reauditoria;
    lineas.push(`  R["Re-auditoría ${r.clave} · ejecución ${r.ejecucion} · nuevos ${r.nuevos.length} · resueltos ${r.resueltos.length}"]:::ok`);
    aristas.push("  OUT --> R");
  }

  return [...lineas, ...aristas, ...clases.map((c) => `  ${c}`)].join("\n");
}

/** Sección Markdown: tabla del recorrido y diagrama Mermaid (GitHub y VS Code lo renderizan). */
export function renderFlujoMarkdown(report: SpectraReport): string[] {
  const filas = pasosFlujo(report).map((p) => `| ${p.paso} | ${limpia(p.componente)} | ${limpia(p.queHizo)} | ${limpia(p.resultado)} |`);
  return [
    "## Recorrido del flujo",
    "",
    "| Paso | Componente | Qué hizo | Resultado |",
    "| --- | --- | --- | --- |",
    ...filas,
    "",
    "```mermaid",
    diagramaMermaid(report),
    "```",
    "",
    "_Verde: usado · gris punteado: omitido · amarillo: warning o mock · rojo: critical._",
    "",
  ];
}

/** Página HTML standalone con el diagrama renderizado (Mermaid desde CDN). */
export function renderFlujoHtml(report: SpectraReport): string {
  const titulo = `Flujo Spectra · ${report.modo}${report.diff?.pr != null ? ` · PR #${report.diff.pr}` : ""}`;
  const tabla = pasosFlujo(report)
    .map((p) => `<tr><td>${p.paso}</td><td>${escapar(p.componente)}</td><td>${escapar(p.queHizo)}</td><td>${escapar(p.resultado)}</td></tr>`)
    .join("\n");
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<title>${escapar(titulo)}</title>
<style>
  body { background:#0f111a; color:#f1f5f9; font-family: -apple-system, Segoe UI, Roboto, sans-serif; margin:24px; }
  h1 { font-size:18px; } table { border-collapse:collapse; width:100%; margin:16px 0; font-size:13px; }
  th, td { border:1px solid #2e354d; padding:6px 8px; text-align:left; vertical-align:top; }
  th { background:#171a26; } .diagrama { background:#131622; border:1px solid #2e354d; border-radius:12px; padding:16px; overflow:auto; }
  .nota { color:#94a3b8; font-size:12px; }
</style>
</head>
<body>
<h1>${escapar(titulo)}</h1>
<div class="diagrama"><pre class="mermaid">${diagramaMermaid(report)}</pre></div>
<table>
<thead><tr><th>Paso</th><th>Componente</th><th>Qué hizo</th><th>Resultado</th></tr></thead>
<tbody>
${tabla}
</tbody>
</table>
<p class="nota">Verde: usado · gris punteado: omitido · amarillo: warning o mock · rojo: critical.</p>
<script type="module">
  import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
  mermaid.initialize({ startOnLoad: true, theme: "dark", flowchart: { curve: "basis" } });
</script>
</body>
</html>
`;
}

function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
