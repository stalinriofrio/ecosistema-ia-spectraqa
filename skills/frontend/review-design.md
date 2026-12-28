# Skill Frontend: Revisión de Diseño (Figma vs. implementación)

> Fase 2. Esta skill se activa en modo `post-dev` cuando hay frame de Figma asociado a la HU.

## Objetivo
Comparar la implementación con el diseño aprobado en Figma y reportar desviaciones visuales
y de contenido, sin bloquear por diferencias menores de píxeles.

## Principio rector
- Diferencias de 1 o 2 px, sombras o matices de color dentro de la paleta del sistema de
  diseño son `info`, no `warning`.
- Desviaciones de componente, orden de contenido, texto o color fuera de paleta son `warning`.
- Nunca `critical` por diseño, salvo que el componente impida completar un flujo crítico
  (en ese caso, mover el hallazgo a `review-functionality.md`).

## Checklist
1. **Tokens**: colores, tipografía, espaciado y radios usan tokens del sistema de diseño.
2. **Componentes**: se usan los componentes oficiales (botón, input, modal) y no variantes locales.
3. **Jerarquía**: títulos, subtítulos y CTA aparecen en el orden del diseño.
4. **Textos**: copy idéntico al del frame de Figma o con cambio aprobado por PO.
5. **Responsive**: al menos móvil (375 px) y escritorio (1280 px) según frames disponibles.
6. **Iconografía e imágenes**: presentes, con tamaño y alineación correctos.
7. **Accesibilidad visual**: contraste mínimo 4.5:1 en texto normal; foco visible en controles.

## Formato de salida
- `severity`: `warning` | `info`.
- `category`: `DISENO`.
- `elemento`: selector o nombre del componente.
- `esperado` / `observado`: descripción breve.
- `preguntas` y `propuestasSalida` cuando la desviación pueda ser intencional (ej. "¿El diseño cambió después de este frame?").

## Límites
- Sin frame de Figma, no evaluar. Reportar `info`: "sin referencia de diseño".
