import type { Finding } from "../types.js";

export type GateStatus = "PASS" | "WARN" | "FAIL";
export type SpectraMode = "warn-only" | "strict";

export interface QualityGateResult {
  status: GateStatus;
  mode: SpectraMode;
  /** true si el resultado real era FAIL y `warn-only` lo degradó a WARN. */
  degradadoDesdeFail: boolean;
  criticos: number;
  advertencias: number;
}

/**
 * Lee SPECTRA_MODE. Vacío o ausente => `warn-only` (default seguro).
 * Valores desconocidos fallan en voz alta para no degradar la configuración en silencio.
 */
export function resolveSpectraMode(env: NodeJS.ProcessEnv = process.env): SpectraMode {
  const valor = (env["SPECTRA_MODE"] ?? "").trim();
  if (valor === "" || valor === "warn-only") return "warn-only";
  if (valor === "strict") return "strict";
  throw new Error(`SPECTRA_MODE inválido: "${valor}". Valores válidos: warn-only | strict`);
}

/**
 * Quality Gate:
 * - Cualquier `critical` => FAIL.
 * - Solo `warning` => WARN.
 * - Sin hallazgos relevantes => PASS.
 * En `warn-only`, FAIL se degrada a WARN (el pipeline no se bloquea).
 */
export function evaluateQualityGate(findings: Finding[], mode: SpectraMode): QualityGateResult {
  const criticos = findings.filter((f) => f.severity === "critical").length;
  const advertencias = findings.filter((f) => f.severity === "warning").length;

  let status: GateStatus = criticos > 0 ? "FAIL" : advertencias > 0 ? "WARN" : "PASS";
  let degradadoDesdeFail = false;
  if (status === "FAIL" && mode === "warn-only") {
    status = "WARN";
    degradadoDesdeFail = true;
  }
  return { status, mode, degradadoDesdeFail, criticos, advertencias };
}

/** Código de salida del proceso. Solo `strict` + FAIL devuelve 1. */
export function exitCodeFor(result: QualityGateResult): number {
  return result.status === "FAIL" ? 1 : 0;
}
