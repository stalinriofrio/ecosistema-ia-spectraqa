import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarMapa, moduloDeArchivo, parsearMapa } from "../src/utils/mapaModulos.js";

test("parsea las 6 filas del mapa real", async () => {
  const mapa = await cargarMapa();
  assert.equal(mapa.length, 6);
  assert.ok(mapa.every((m) => m.rutas.length > 0));
});

test("marca como crítico el módulo de reglas de negocio", async () => {
  const mapa = await cargarMapa();
  const m = moduloDeArchivo("src/business-rules.js", mapa);
  assert.ok(m);
  assert.equal(m.critico, true);
});

test("archivo sin módulo devuelve null (no se oculta)", async () => {
  const mapa = await cargarMapa();
  assert.equal(moduloDeArchivo("src/nuevo-archivo.js", mapa), null);
});

test("ruta de directorio cubre sus archivos", async () => {
  const mapa = parsearMapa("| Módulo | Rutas | Flujos dependientes | Crítico | Motivo |\n|---|---|---|---|---|\n| Config | `.github/` | x | no | y |");
  assert.ok(moduloDeArchivo(".github/workflows/ci-cd.yml", mapa));
});
