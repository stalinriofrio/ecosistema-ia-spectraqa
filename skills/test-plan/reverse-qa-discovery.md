# Skill: Modo Discovery (ingeniería inversa desde el diff)

## Objetivo
Cuando una rama tiene código y no tiene Historia de Usuario, proponer un borrador de HU
con criterios de aceptación a partir del diff, para validarlo con DEV y PO.

## Principio rector
- El código describe lo que se hizo, no lo que se quiso. Todo borrador es una hipótesis.
- Marcar cada criterio como `[INFERIDO]` (deducido del código) o `[CONFIRMAR]` (requiere
  decisión de negocio).
- No inventar reglas de negocio que no aparezcan en el código, tests o nombres de archivos.

## Fuentes permitidas (en orden de confianza)
1. Tests nuevos o modificados (describen comportamiento esperado).
2. Validaciones y reglas de negocio en el código (condiciones, mensajes de error, constantes).
3. Nombres de rutas, endpoints, componentes y campos.
4. Mensajes de commit y descripción del PR.

## Procedimiento
1. Listar archivos cambiados agrupados por capa: frontend, backend, datos, configuración, tests.
2. Identificar el comportamiento de usuario que cambia (no la implementación).
3. Redactar la HU en formato:
   `Como <rol> quiero <acción> para <beneficio>.`
   Si el beneficio no es inferible, dejarlo como `[CONFIRMAR]`.
4. Redactar criterios en Dado/Cuando/Entonces, cada uno con etiqueta `[INFERIDO]` o `[CONFIRMAR]`.
5. Listar supuestos y preguntas para DEV y PO.
6. Detectar código sin cobertura de tests y reportarlo como riesgo `warning`.

## Formato de salida
- `titulo`: título propuesto.
- `historia`: texto en formato "Como… quiero… para…".
- `criterios`: lista de `{ etiqueta: "INFERIDO" | "CONFIRMAR", texto }`.
- `supuestos`: lista de strings.
- `preguntas`: lista de `{ destinatario: "DEV" | "PO", pregunta }`.
- `archivosAnalizados`: lista de rutas.

## Ejemplo
Diff: se agrega `src/auth/resetToken.ts` con `EXPIRY_MINUTES = 30` y tests de expiración.
- Título: "Expiración de enlace de recuperación de contraseña"
- Criterio `[INFERIDO]`: "Dado un enlace generado hace más de 30 minutos, Cuando el usuario lo abre, Entonces ve un mensaje de expiración."
- Pregunta (PO): "¿30 minutos es la regla de negocio o un valor provisional?"

## Límites
- No proponer cambios de código en este modo. Solo documentar lo existente.
- Si el diff es demasiado grande (más de 50 archivos), analizar primero las rutas de mayor riesgo y reportar el resto como no analizado.

## Destino en el Plan de Certificación (plan-certificacion.md)
- `titulo` e `historia` inferidos → **2 CONTEXTO** (criterios sin HU).
- `supuestos` → **9 SUPUESTOS**.
- `preguntas` de PO/DEV sin respuesta → **8 LIMITACIONES** (hasta resolverlas).
