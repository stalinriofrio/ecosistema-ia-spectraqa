# Skill: Auditoría INVEST de Historias de Usuario

## Objetivo
Evaluar una Historia de Usuario (HU) contra los criterios INVEST y señalar riesgos
para llevarlos a la mesa de refinamiento con DEV, PO o Stakeholder.

## Principio rector (NO negociable)
- NUNCA bloquees una HU por redacción imperfecta.
- Todo hallazgo INVEST se emite con severidad `warning`. Nunca `critical`.
- El objetivo es conversar, no aprobar ni rechazar. Un WARNING es una pregunta abierta.

## Criterios y señales de alerta

| Criterio | Pregunta que responde | Señal de alerta (WARNING) |
|----------|----------------------|---------------------------|
| **I** Independent | ¿Se puede entregar sin esperar otra HU? | Menciona dependencia explícita o requiere otra HU en curso. |
| **N** Negotiable | ¿Se puede discutir el alcance o la solución? | Impone implementación (tabla, endpoint, librería) en vez de describir el valor. |
| **V** Valuable | ¿Aporta valor a un usuario o negocio concreto? | No existe cláusula de beneficio ("para…", "con el fin de…"). |
| **E** Estimable | ¿El equipo puede estimar el esfuerzo? | Criterios con adjetivos subjetivos ("rápido", "fácil", "adecuado", "bonito"). |
| **S** Small | ¿Cabe en un sprint? | Más de 6 criterios de aceptación o mezcla de varios flujos. |
| **T** Testable | ¿Se puede verificar con pasos y resultado observable? | Criterio sin resultado medible ni comportamiento observable. |

## Procedimiento
1. Leer título, descripción, criterios de aceptación y dependencias de la HU.
2. Evaluar cada criterio INVEST con la señal de alerta de la tabla.
3. Por cada señal detectada, generar un hallazgo con los campos:
   - `criterio`: I, N, V, E, S o T.
   - `riesgo`: una frase que explique qué puede pasar si no se aclara (impacto, no culpa).
   - `preguntas`: 1 a 3 preguntas concretas y cerradas cuando sea posible.
   - `propuestasSalida`: 1 a 2 salidas accionables (ej. "dividir en HU-A y HU-B", "fijar umbral en 2 s").
   - `destinatario`: `DEV` (técnico), `PO` (valor/alcance) o `STAKEHOLDER` (regla de negocio).
4. Si no hay señales, emitir cero hallazgos. No inventes observaciones para "cubrir" el checklist.

## Formato de salida
- `severity`: siempre `warning`.
- `category`: `INVEST`.
- Un hallazgo por criterio INVEST afectado (no por cada palabra detectada).

## Tono
- Neutro y factual. Sin juicios sobre quien escribió la HU.
- Preguntas que se puedan responder en una reunión de 5 minutos.

## Ejemplo
HU: "Como cliente quiero recuperar mi contraseña rápido para no depender de soporte."
- E (Estimable): WARNING. Riesgo: "rápido" no es medible; el equipo no puede estimar ni probar.
  Pregunta (PO): "¿Cuál es el tiempo máximo aceptable para recibir el correo de recuperación?"
  Salida: "Fijar umbral explícito (ej. 60 s en p95)."
- T (Testable): WARNING. Pregunta (DEV): "¿El correo caduca? ¿Cuánto tiempo?"
  Salida: "Agregar criterio: enlace expira a los 30 min y muestra mensaje de error al usarlo."

## Relación con otras skills
- Los riesgos de negocio se evalúan en [product-risks.md](product-risks.md).
- Los escenarios se generan en [../test-plan/generate-cases.md](../test-plan/generate-cases.md).
