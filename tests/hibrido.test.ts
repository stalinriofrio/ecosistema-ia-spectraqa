import { test } from "node:test";
import assert from "node:assert/strict";
import { modoLLM } from "../src/utils/config.js";
import { redactarSecretos, MARCA_REDACTADO } from "../src/utils/redactar.js";
import { celdaCsv, tablaACsv } from "../src/utils/exportCsv.js";

test("modoLLM: default auto, acepta mock y real, rechaza valores inválidos", () => {
  assert.equal(modoLLM({}), "auto");
  assert.equal(modoLLM({ SPECTRA_LLM: "MOCK" }), "mock");
  assert.equal(modoLLM({ SPECTRA_LLM: " real " }), "real");
  assert.throws(() => modoLLM({ SPECTRA_LLM: "siempre" }), /SPECTRA_LLM inválido/);
});

test("redactarSecretos: quita tokens con prefijo y conserva el texto normal", () => {
  const github = "github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz";
  const salida = redactarSecretos(`token ${github} y texto normal`);
  assert.ok(!salida.includes(github));
  assert.ok(salida.includes(MARCA_REDACTADO));
  assert.ok(salida.includes("texto normal"));
});

test("redactarSecretos: en asignaciones conserva la clave y redacta el valor", () => {
  const salida = redactarSecretos('LLM_API_KEY="abc123def456" y password: hunter22xx');
  assert.ok(!salida.includes("abc123def456"));
  assert.ok(!salida.includes("hunter22xx"));
  assert.match(salida, /LLM_API_KEY|api[_-]?key/i);
});

test("redactarSecretos: redacta bloques de clave privada", () => {
  const pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQEA\n-----END RSA PRIVATE KEY-----";
  assert.equal(redactarSecretos(pem), "-----REDACTED PRIVATE KEY-----");
});

test("celdaCsv: escapa comas, comillas y saltos de línea", () => {
  assert.equal(celdaCsv("simple"), "simple");
  assert.equal(celdaCsv("a, b"), '"a, b"');
  assert.equal(celdaCsv('dice "hola"'), '"dice ""hola"""');
  assert.equal(celdaCsv("línea1\nlínea2"), "línea1 línea2");
});

test("tablaACsv: cabecera y filas con separador coma", () => {
  const csv = tablaACsv(["ID", "Título"], [["TC-1", "Login, con coma"]]);
  assert.equal(csv, 'ID,Título\nTC-1,"Login, con coma"\n');
});
