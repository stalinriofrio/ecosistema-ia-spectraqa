/**
 * Redacción de secretos conocidos antes de enviar texto al LLM o publicarlo en un reporte.
 * Cubre tokens con prefijo conocido y asignaciones tipo `API_KEY=...`. No es exhaustivo:
 * es una capa de defensa, no sustituye a no poner secretos en el código.
 */
const PATRONES: readonly RegExp[] = [
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /sk-[A-Za-z0-9_-]{20,}/g,
  /AIza[0-9A-Za-z_-]{30,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /xox[abprs]-[A-Za-z0-9-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/gi,
  /((?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*)(["']?)[^\s"'`,;]{6,}\2/gi,
];

export const MARCA_REDACTADO = "[REDACTADO]";

export function redactarSecretos(texto: string): string {
  let salida = texto;
  for (const patron of PATRONES) {
    salida = salida.replace(patron, (coincidencia: string, ...args: unknown[]) => {
      // Solo los patrones de asignación tienen grupos de texto: el primero es la clave.
      const prefijo = typeof args[0] === "string" ? args[0] : undefined;
      const comilla = typeof args[1] === "string" ? args[1] : "";
      if (prefijo !== undefined) return `${prefijo}${comilla}${MARCA_REDACTADO}${comilla}`;
      return coincidencia.startsWith("-----BEGIN") ? "-----REDACTED PRIVATE KEY-----" : MARCA_REDACTADO;
    });
  }
  return salida;
}
