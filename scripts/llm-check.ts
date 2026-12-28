/**
 * Diagnóstico de la conexión al LLM. No imprime la API key.
 * Uso: npm run llm:check
 */
import "dotenv/config";
import { z } from "zod";
import { callLLM, LLMNoConfiguradoError } from "../src/utils/llmClient.js";

const env = process.env;
const provider = (env["LLM_PROVIDER"] ?? "").trim() || "openai";
const model = (env["LLM_MODEL"] ?? "").trim() || "(por defecto del proveedor)";
const base = (env["LLM_BASE_URL"] ?? "").trim() || "(por defecto del proveedor)";

console.log(`Proveedor: ${provider} · modelo: ${model} · base: ${base}`);

try {
  const resultado = await callLLM(
    "Eres un verificador de conexión.",
    'Responde {"ok": true, "eco": "llm-check"}.',
    z.object({ ok: z.boolean(), eco: z.string() }),
  );
  console.log(`OK: respuesta válida del modelo ${JSON.stringify(resultado)}`);
} catch (error) {
  if (error instanceof LLMNoConfiguradoError) {
    console.error("LLM_API_KEY vacía: el LLM no está configurado.");
  } else {
    console.error(`FALLO: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exitCode = 1;
}
