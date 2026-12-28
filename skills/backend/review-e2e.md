# Skill Backend: Revisión E2E

> Fase 3. Se activa en modo `post-dev` para flujos críticos que cruzan frontend y backend.

## Objetivo
Diseñar y revisar pruebas end-to-end que recorran el flujo completo (UI → API → persistencia → respuesta)
para los flujos críticos afectados por la HU.

## Principio rector
- Solo E2E para flujos críticos y happy path de criterios principales. El resto, pruebas unitarias o de integración.
- Datos aislados: cada prueba crea y limpia sus propios datos ficticios.
- Pruebas deterministas: sin dependencias de hora actual, orden ni datos compartidos.

## Procedimiento
1. Identificar flujos críticos tocados (ver `skills/risks/product-risks.md`).
2. Por cada flujo, definir:
   - Precondición (datos de prueba y usuario de prueba).
   - Pasos desde la UI.
   - Verificación en UI, en API y, si aplica, en base de datos de prueba.
   - Limpieza al terminar.
3. Revisar pruebas existentes:
   - Selectores estables (`data-testid` o roles accesibles), no clases CSS ni posiciones.
   - Esperas explícitas por estado, no `sleep` fijos.
   - Sin credenciales reales en el código.
4. Reportar flujos críticos sin cobertura E2E como `warning`.

## Formato de salida
- `severity`: `critical` | `warning` | `info`.
- `category`: `E2E`.
- `flujo`, `cobertura` (`existe` | `falta` | `fragil`), `pasos`, `verificaciones`, `propuestasSalida`.

## Límites
- No ejecutar E2E contra producción.
- No almacenar credenciales ni tokens en el repositorio.
