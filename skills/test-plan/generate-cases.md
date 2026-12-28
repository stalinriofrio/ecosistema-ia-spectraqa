# Skill: Generación de Escenarios Dado / Cuando / Entonces

## Objetivo
Generar escenarios funcionales a partir de los criterios de aceptación de una HU, con
cobertura de happy path, casos negativos y casos borde, y una tabla de Datos de Prueba.

## Principio rector
- Cada criterio de aceptación debe tener al menos un escenario.
- No inventes reglas de negocio. Si un criterio es ambiguo, el escenario se marca
  `[PENDIENTE]` y se agrega la pregunta correspondiente.
- Un escenario = un comportamiento observable.

## Tipos de escenario
- **happy**: flujo exitoso con datos válidos.
- **negativo**: entrada inválida, permiso insuficiente, dependencia caída, dato faltante.
- **borde**: límites (mínimo, máximo, vacío, exactamente en el umbral), concurrencia,
  caducidad, zona horaria, caracteres especiales, idioma/acentos.

## Estructura de cada escenario
```
ID: CP-<HU>-<NN>
Tipo: happy | negativo | borde
Título: <frase corta>
Dado <precondición con datos concretos>
Cuando <acción única del usuario o sistema>
Entonces <resultado observable y verificable>
```

Reglas de redacción:
- Una sola acción en "Cuando".
- "Entonces" debe ser verificable (mensaje exacto, estado, código HTTP, registro creado).
- Usar datos concretos en lugar de "un usuario válido".

## Tabla de Datos de Prueba
Generar una tabla con el formato:

| Campo | Válido | Inválido | Borde | Notas |
|-------|--------|----------|-------|-------|

- Incluir al menos un valor por campo en cada columna relevante.
- Marcar "N/A" donde la columna no aplique.
- Los datos deben ser ficticios. Nunca usar datos reales de clientes.

## Procedimiento
1. Listar criterios de aceptación con su ID.
2. Por cada criterio, generar 1 happy, 1 a 2 negativos y 1 borde cuando aplique.
3. Extraer campos y valores para la tabla de Datos de Prueba.
4. Revisar duplicados y fusionar escenarios con el mismo "Entonces".
5. Listar preguntas abiertas al final.

## Ejemplo
Criterio: "El enlace de recuperación expira a los 30 minutos."

```
ID: CP-HU452-03
Tipo: borde
Título: Enlace de recuperación vencido
Dado un usuario con enlace de recuperación generado hace 31 minutos
Cuando abre el enlace
Entonces ve el mensaje "El enlace expiró. Solicita uno nuevo." y no puede cambiar la contraseña
```

| Campo | Válido | Inválido | Borde | Notas |
|-------|--------|----------|-------|-------|
| Email | qa.user@example.com | qa.user@ | a@b.co | Solo dominios de prueba |
| Contraseña nueva | Abcd#1234 | abc | 8 caracteres exactos | Confirmar regla con PO |

## Salida estructurada (contrato con el agente)
- `escenarios`: lista de `{ id, tipo, titulo, dado, cuando, entonces }`.
- `datos`: lista de `{ campo, valido, invalido, borde, notas }`.
- `preguntas`: lista de strings.

## Destino en el Plan de Certificación (plan-certificacion.md)
- `escenarios` happy y negativos → **6 ESTRATEGIA** (flujo funcional/E2E y manejo de errores y validaciones).
- Tipos de técnica usados (happy, negativo, borde) → **7 TÉCNICAS A IMPLEMENTAR**.
- `datos` (tabla de datos ficticios) → **11 DATOS DE PRUEBA**.
