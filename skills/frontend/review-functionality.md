# Skill Frontend: Revisión de Funcionalidad

> Fase 2. Se activa en modo `post-dev` junto con `review-design.md`.

## Objetivo
Verificar que la interfaz se comporta según los criterios de aceptación, incluyendo los
estados que suelen olvidarse: vacío, carga y error.

## Principio rector
- Un flujo crítico roto es `critical`. Un estado faltante es `warning`.
- Todo estado no implementado debe reportarse, aunque el flujo feliz funcione.

## Estados obligatorios
Para cada pantalla o componente que muestre datos del backend, verificar:

| Estado | Qué debe pasar | Si falta |
|--------|----------------|----------|
| **Vacío** | Mensaje claro y acción sugerida (ej. "Aún no tienes pedidos. Crea uno."). | `warning` |
| **Carga** | Indicador visible (skeleton o spinner) y controles deshabilitados durante la petición. | `warning` |
| **Error** | Mensaje comprensible, sin stack trace ni códigos internos; opción de reintentar. | `warning` |
| **Éxito** | Confirmación visible y estado actualizado sin recargar manualmente. | `warning` |
| **Sin permisos** | Redirección o mensaje, sin exponer datos. | `critical` si expone datos |

## Checklist de funcionalidad
1. Cada criterio de aceptación se puede ejecutar de punta a punta en la UI.
2. Validaciones de formulario: mensajes junto al campo, sin perder datos ingresados.
3. Doble clic o reenvío: no duplica acciones (botón deshabilitado o idempotencia).
4. Navegación: botón atrás y recarga conservan el estado esperado.
5. Campos obligatorios y límites coinciden con el criterio de aceptación.
6. Errores de red: la UI no queda bloqueada en estado de carga.

## Formato de salida
- `severity`: `critical` | `warning` | `info`.
- `category`: `FUNCIONALIDAD` o `ESTADO`.
- `pantalla`, `estado` (vacío/carga/error/éxito/permisos), `pasosParaReproducir`, `resultadoEsperado`, `resultadoObservado`.

## Límites
- Reproducir solo con datos de prueba ficticios.
- No evaluar diseño visual aquí; eso corresponde a `review-design.md`.
