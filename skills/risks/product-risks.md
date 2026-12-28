# Skill: Riesgos de Producto y Negocio

## Objetivo
Evaluar el impacto de una HU en el negocio, identificar flujos críticos afectados y
proponer mitigaciones concretas antes de que el cambio llegue a producción.

## Principio rector
- Riesgo es impacto potencial, no culpa. Describe el escenario, no a la persona.
- Un hallazgo `critical` solo aplica si hay pérdida de dinero, datos, acceso o cumplimiento
  (regulatorio/legal). Todo lo demás es `warning` o `info`.
- Aun en `critical`, la mitigación propuesta es siempre accionable y revisable por humanos.

## Flujos críticos (base inicial, ampliable por proyecto)
- Autenticación e inicio de sesión.
- Registro y recuperación de cuenta.
- Pagos, cobros, facturación y reembolsos.
- Datos personales y consentimientos (PII).
- Permisos y roles.
- Integraciones con sistemas externos (ERP, CRM, pasarelas).

## Procedimiento
1. Identificar qué flujos de la lista anterior toca la HU (directa o indirectamente).
2. Para cada flujo tocado, estimar:
   - **Probabilidad**: baja / media / alta (según complejidad y cambios de contrato).
   - **Impacto**: bajo / medio / alto (usuarios afectados, dinero, datos, reputación).
3. Clasificar:
   - Impacto alto + probabilidad media/alta → `critical` (requiere mitigación antes de QA).
   - Impacto medio → `warning`.
   - Impacto bajo → `info`.
4. Proponer mitigaciones de tipo: prueba específica, feature flag, despliegue gradual,
   monitoreo, reversión, validación con PO o Stakeholder.
5. Listar la regla de negocio implícita que haya que confirmar.

## Formato de salida
- `category`: `NEGOCIO` o `FLUJO`.
- `riesgo`: escenario concreto ("usuarios con cuenta bloqueada no podrán recuperar acceso").
- `preguntas`: qué confirmar con PO o Stakeholder.
- `propuestasSalida`: mitigaciones ordenadas de menor a mayor costo.
- `destinatario`: `PO`, `STAKEHOLDER` o `DEV`.

## Ejemplo
HU que cambia el cálculo de descuento en checkout:
- `critical` (FLUJO: Pagos). Riesgo: cobro incorrecto a clientes con cupón combinado.
  Pregunta (STAKEHOLDER): "¿Se permite acumular cupón y descuento por volumen?"
  Mitigación: validar en staging con 5 casos de cobro conocidos; activar con feature flag al 5% de tráfico.

## Límites
- No decidir reglas de negocio: solo marcar lo que hay que confirmar.
- No recomendar cambios de arquitectura como mitigación de riesgo de negocio.
