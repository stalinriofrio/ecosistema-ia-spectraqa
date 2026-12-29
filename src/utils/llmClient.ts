import { avisoMock, llmConfigurada, modoLLM, usarMockDatos } from "./config.js";
import { redactarSecretos } from "./redactar.js";
import { z } from "zod";

export type LLMProvider = "openai" | "gemini" | "anthropic";

/** Error controlado: no hay LLM_API_KEY. Los agentes lo capturan y usan el modo mock. */
export class LLMNoConfiguradoError extends Error {
  constructor() {
    super("LLM_API_KEY no definida");
    this.name = "LLMNoConfiguradoError";
  }
}

const TIMEOUT_MS = 60_000;
const PROVIDERS: readonly LLMProvider[] = ["openai", "gemini", "anthropic"];

function leerProvider(env: NodeJS.ProcessEnv): LLMProvider {
  const valor = (env["LLM_PROVIDER"] ?? "").trim() || "openai";
  if (!(PROVIDERS as readonly string[]).includes(valor)) {
    throw new Error(`LLM_PROVIDER inválido: "${valor}". Valores: openai | gemini | anthropic`);
  }
  return valor as LLMProvider;
}

/**
 * Llama al LLM y devuelve un objeto validado con `schema`.
 * Pide JSON únicamente; si la respuesta no es JSON válido o no cumple el schema, lanza error.
 */
export async function callLLM<T>(systemPrompt: string, userPrompt: string, schema: z.ZodType<T>): Promise<T> {
  const env = process.env;
  const apiKey = (env["LLM_API_KEY"] ?? "").trim();
  if (apiKey === "") throw new LLMNoConfiguradoError();

  const provider = leerProvider(env);
  const model = (env["LLM_MODEL"] ?? "").trim() || defaultModel(provider);
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema));

  const system =
    `${systemPrompt}\n\n` +
    `Responde ÚNICAMENTE con JSON válido (sin markdown, sin texto antes o después) que cumpla este JSON Schema:\n${jsonSchema}`;

  const texto = await enviar(provider, apiKey, model, system, userPrompt);
  const json = extraerJson(texto);

  const resultado = schema.safeParse(json);
  if (!resultado.success) {
    throw new Error(`La respuesta del LLM no cumple el schema: ${resultado.error.message}`);
  }
  return resultado.data;
}

/**
 * Llamada con fallback: devuelve `null` (sin error) si USE_MOCK_DATA=true o falta LLM_API_KEY,
 * para que el agente use sus reglas mock. Errores reales del proveedor sí se propagan.
 */
export async function intentarLLM<T>(
  origen: string,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const modo = modoLLM();
  if (modo === "mock") return null;
  if (modo === "real") {
    if (!llmConfigurada()) throw new Error("SPECTRA_LLM=real exige LLM_API_KEY");
    return callLLM(systemPrompt, redactarSecretos(userPrompt), schema);
  }
  if (usarMockDatos()) return null;
  if (!llmConfigurada()) {
    avisoMock(origen, "falta LLM_API_KEY");
    return null;
  }
  return callLLM(systemPrompt, redactarSecretos(userPrompt), schema);
}

function defaultModel(provider: LLMProvider): string {
  if (provider === "openai") return "gpt-4o-mini";
  if (provider === "gemini") return "gemini-2.0-flash";
  return "claude-sonnet-5-6";
}

async function enviar(provider: LLMProvider, apiKey: string, model: string, system: string, user: string): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let res: Response;

  if (provider === "openai") {
    const base = (process.env["LLM_BASE_URL"] ?? "").trim() || "https://api.openai.com/v1";
    res = await fetch(`${base.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
  } else if (provider === "gemini") {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0 },
      }),
    });
  } else {
    const base = (process.env["LLM_BASE_URL"] ?? "").trim() || "https://api.anthropic.com";
    res = await fetch(`${base.replace(/\/+$/, "")}/v1/messages`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
  }

  if (!res.ok) {
    // Solo estado y un fragmento del cuerpo: nunca la API key.
    const cuerpo = (await res.text()).slice(0, 200);
    throw new Error(`Error del proveedor LLM ${provider} (HTTP ${res.status}): ${cuerpo}`);
  }

  const crudo = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(crudo);
  } catch {
    // Suele pasar cuando el endpoint es un proxy o una página, no el API del modelo.
    throw new Error(
      `Respuesta no JSON de ${provider} (HTTP ${res.status}): "${crudo.slice(0, 200)}". ` +
        `Revisa LLM_BASE_URL (${(process.env["LLM_BASE_URL"] ?? "").trim() || "por defecto"}) y que el token tenga acceso al modelo.`,
    );
  }
  return extraerTexto(provider, data);
}

function extraerTexto(provider: LLMProvider, data: unknown): string {
  const d = data as Record<string, any>;
  let texto: unknown;
  if (provider === "openai") texto = d["choices"]?.[0]?.message?.content;
  else if (provider === "gemini") texto = d["candidates"]?.[0]?.content?.parts?.[0]?.text;
  else texto = d["content"]?.[0]?.text;
  if (typeof texto !== "string" || texto.trim() === "") {
    throw new Error(`Respuesta vacía del proveedor LLM ${provider}`);
  }
  return texto;
}

/** Acepta JSON directo o envuelto en ```json ... ```. */
function extraerJson(texto: string): unknown {
  const limpio = texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(limpio);
  } catch {
    throw new Error("El LLM no devolvió JSON válido");
  }
}
