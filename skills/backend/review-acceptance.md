# Skill Backend: Revisión de Criterios de Aceptación

> Fase 3. Se activa en modo `post-dev` cuando el diff toca endpoints, servicios o reglas de negocio.

## Objetivo
Verificar que cada criterio de aceptación tiene respaldo en el backend: validación,
regla de negocio, código de respuesta y efecto persistido.

## Principio rector
- Un criterio sin implementación o sin test es `warning`.
- Una regla de negocio implementada distinta al criterio es `critical`.
- Si el criterio es ambiguo, la respuesta es una pregunta a PO, no un fallo.

## Procedimiento
1. Listar criterios de aceptación de la HU con ID.
2. Por cada criterio, ubicar en el diff: validación, servicio o persistencia responsable.
3. Verificar:
   - Código HTTP correcto (400 validación, 401 sin sesión, 403 sin permiso, 404, 409 conflicto, 422 regla de negocio, 500 nunca expuesto).
   - Mensaje de error sin datos internos.
   - Efecto persistido (registro creado, estado actualizado, evento emitido).
   - Idempotencia en operaciones reintentables.
   - Límites y valores coinciden con el criterio.
4. Verificar que existe test unitario o de integración para el criterio.

## Formato de salida
- `severity`: `critical` | `warning` | `info`.
- `category`: `BACKEND`.
- `criterioId`, `evidencia` (archivo:línea), `brecha`, `preguntas`, `propuestasSalida`.

## Límites
- No modificar código. Solo reportar brechas.
- Sin acceso a la base de datos real: validar por código y tests.
