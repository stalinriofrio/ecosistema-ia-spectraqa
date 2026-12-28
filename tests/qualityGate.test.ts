import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateQualityGate, exitCodeFor, resolveSpectraMode } from "../src/utils/qualityGate.js";
import type { Finding } from "../src/types.js";

function hallazgo(severity: Finding["severity"]): Finding {
  return {
    id: `T-${severity}`,
    severity,
    category: "TEST",
    titulo: severity,
    riesgo: "r",
    preguntas: [],
    propuestasSalida: [],
    destinatario: "QA",
  };
}

test("sin hallazgos da PASS", () => {
  assert.equal(evaluateQualityGate([], "strict").status, "PASS");
});

test("solo warning da WARN y no bloquea", () => {
  const r = evaluateQualityGate([hallazgo("warning")], "strict");
  assert.equal(r.status, "WARN");
  assert.equal(exitCodeFor(r), 0);
});

test("critical en strict da FAIL con exit code 1", () => {
  const r = evaluateQualityGate([hallazgo("critical")], "strict");
  assert.equal(r.status, "FAIL");
  assert.equal(r.degradadoDesdeFail, false);
  assert.equal(exitCodeFor(r), 1);
});

test("critical en warn-only se degrada a WARN", () => {
  const r = evaluateQualityGate([hallazgo("critical")], "warn-only");
  assert.equal(r.status, "WARN");
  assert.equal(r.degradadoDesdeFail, true);
  assert.equal(exitCodeFor(r), 0);
});

test("SPECTRA_MODE vacío es warn-only y valor desconocido falla", () => {
  assert.equal(resolveSpectraMode({}), "warn-only");
  assert.equal(resolveSpectraMode({ SPECTRA_MODE: "strict" }), "strict");
  assert.throws(() => resolveSpectraMode({ SPECTRA_MODE: "raro" }));
});
