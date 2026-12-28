# Mapa de módulos — Mini-Checkout v1.0 (repo `stalinriofrio/Demostracio-nIA`)

Fuente: `docs/contexto-app.md` y estructura real del repositorio. Lo usan regression-impact.md y
plan-certificacion.md para mapear cada archivo cambiado a un módulo funcional.

## Contrato (no cambiar encabezados)
- `Rutas`: rutas exactas entre backticks. Una ruta que termina en `/` cubre todo el directorio.
- `Crítico`: `sí` si el módulo toca un flujo crítico (autenticación, pagos o importes, datos personales,
  permisos, integraciones externas). Si no, `no`.
- Un archivo que no aparece en ninguna fila se reporta en `noAnalizado`. Nunca se ignora.

| Módulo | Rutas | Flujos dependientes | Crítico | Motivo |
|--------|-------|---------------------|---------|--------|
| Reglas de negocio: precios, descuento, IVA y validaciones | `src/business-rules.js` | Cálculo del resumen (subtotal, descuento, IVA 15 %, total); validación de plan, cantidad, código, nombre, correo, teléfono y documento | sí | Define importes y reglas de datos personales; un error cambia el total cobrado o deja pasar datos inválidos. |
| Envío de pedido (integración) | `src/api-mock.js` | Confirmar solicitud; éxito con `ORD-XXXX`; fallo de red (`error@test.com`); botón "Enviando…" | sí | Integración con API (mock hoy, real después). Un cambio rompe la confirmación o el manejo de error. |
| Interacción y estado del formulario | `src/app.js` | Resumen en vivo; errores por campo; mensaje general; limpieza tras éxito; conservación de datos tras error de red | no | Conecta DOM y reglas; no define importes. Los fallos aquí son visibles en UI. |
| Formulario y estilos | `src/index.html`, `src/styles.css` | Estructura del formulario, resumen, mensajes y estados visuales | no | Solo estructura y presentación; sin lógica de negocio. |
| Documentación de reglas | `docs/` | Referencia de QA (no es código ejecutable) | no | Cambios aquí no alteran comportamiento; sí cambian la especificación esperada. |
| Configuración del repositorio | `.github/`, `.gitignore`, `LICENSE` | Plantilla de PR, ignorados, licencia | no | Sin impacto funcional. |

## Flujos de regresión mínimos (humo)
1. Selección de plan, cantidad 1 y envío exitoso con número de orden `ORD-XXXX`.
2. Código `DESC10` o `PRO20`: resumen con descuento y IVA 15 % según el ejemplo de contexto-app.md (total $103.50 para Pro × 2 con DESC10).
3. Correo `error@test.com`: mensaje de error de red y datos conservados.
4. Teléfono de 9 o 11 dígitos: error bajo el campo y no se llama a la API.

## Límites
- Este mapa describe la v1.0 del repo objetivo. Si aparecen carpetas nuevas (por ejemplo `tests/`), agregarlas aquí antes de certificar.
- Ninguna ruta de prueba existe hoy; el riesgo "sin tests" aplica a todo módulo crítico.
