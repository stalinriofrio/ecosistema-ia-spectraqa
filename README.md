# Spectra · Ecosistema de agentes de QA

Spectra es un asistente de QA que revisa historias de usuario (HU) y pull requests (PR) y te entrega,
en un solo reporte, qué probar, qué riesgos tiene el cambio y qué preguntas aclarar antes de aprobar.

Se conecta a **Jira** (HU), **GitHub** (ramas, PR y diff) y **Figma** (diseño), y usa un **LLM** para
redactar el análisis con las reglas de las skills de QA que viven en `skills/`.

> Estado: la lógica de los 4 modos, el Quality Gate, el Plan de Certificación y el recorrido del flujo
> funcionan con datos mock. La conexión real al LLM todavía no está verificada (ver [Estado actual](#estado-actual)).

---

## Qué te ayuda como QA

- **Antes de refinar (pre-dev):** revisa la HU de Jira, marca criterios ambiguos, propone escenarios
  Dado/Cuando/Entonces y tabla de datos ficticios, y lista preguntas para PO y DEV.
- **Cuando hay código sin HU (discovery):** lee el diff de una rama y propone un borrador de HU con
  criterios marcados como `[INFERIDO]` o `[CONFIRMAR]`.
- **Antes de abrir el PR (desk-check):** cruza la rama con la HU, revisa frontend y backend contra Figma
  y criterios, y arma un checklist para la sesión QA + DEV.
- **En el PR (post-dev):** genera contexto del cambio, riesgos con mitigación, módulos afectados, casos de
  regresión con pasos, escenarios con datos, y un **Plan de Certificación QA** de 12 secciones listo para
  diligenciar.
- **Quality Gate:** un veredicto `PASS`, `WARN` o `FAIL` que dice si el cambio puede seguir.
- **Re-auditoría:** en cada nueva corrida del mismo PR, te dice qué hallazgos son nuevos, cuáles se
  resolvieron y cuáles siguen.
- **Recorrido del flujo:** un diagrama de qué MCP, agentes y skills se usaron en esa corrida, y por qué
  algunos se omitieron.

---

## Modos de uso

| Modo | Cuándo | Argumentos | Qué hace |
|------|--------|------------|----------|
| `pre-dev` | La HU está en Jira y aún no hay código | `--hu HU-452` | Auditoría INVEST, escenarios Dado/Cuando/Entonces, datos de prueba, preguntas PO/DEV |
| `discovery` | Hay una rama sin HU | `--branch <rama>` | Borrador de HU y criterios desde el diff |
| `desk-check` | Hay rama o PR y HU, antes de aprobar | `--hu HU-452 --pr 118` o `--branch <rama>` | Los 4 agentes + Plan de Certificación |
| `post-dev` | El PR está abierto | `--pr 118` | Los 4 agentes + Plan de Certificación; `--publish` comenta en el PR |

Si no pasas `--mode`, Spectra lo infiere de los argumentos.

Flags adicionales: `--figma <url>` (frame de diseño, si no viene en la HU), `--publish` (comenta en Jira
o en el PR; sólo `pre-dev` y `post-dev`), `--help`.

---

## Cómo funciona

```
Trigger (CLI o GitHub Actions)
   │
   ▼
Capa MCP ──► Jira (HU) · GitHub (diff/PR) · Figma (frame)
   │           └─ lo que no aplica al modo se omite y queda registrado con el motivo
   ▼
Orquestador (src/orchestrator/spectra.ts) ── enruta según el modo
   │
   ▼
Agentes                                  Skills (skills/…)
 ├─ Riesgos      ─────────────────────── risks/invest-audit.md, risks/product-risks.md
 ├─ Test Plan    ─────────────────────── test-plan/*.md (regresión, escenarios, discovery)
 ├─ Frontend     ─────────────────────── frontend/review-design.md, review-functionality.md
 └─ Backend      ─────────────────────── backend/review-acceptance.md, review-e2e.md
   │
   ▼
Quality Gate (PASS / WARN / FAIL) + Re-auditoría (si es PR o rama)
   │
   ▼
Salidas: reporte-<etiqueta>.md · flujo-<etiqueta>.html · comentario en Jira o PR (con --publish)
```

- Cada agente lee su skill como instrucciones para el LLM. Si no hay LLM, usa reglas mock que sólo
  cubren lo básico.
- Un **hallazgo** tiene severidad `critical`, `warning` o `info`, y un destinatario (`DEV`, `PO`, `QA`,
  `STAKEHOLDER`).
- El **Quality Gate** sólo bloquea con `critical`. Un `warning` nunca bloquea por sí solo.

### Quality Gate

| Resultado | Cuándo |
|-----------|--------|
| `PASS` | Sin hallazgos |
| `WARN` | Hay `warning`, sin `critical` |
| `FAIL` | Hay al menos un `critical` |

`SPECTRA_MODE=warn-only` (valor por defecto) degrada `FAIL` a `WARN`; el pipeline no se bloquea.
Con `SPECTRA_MODE=strict`, `FAIL` devuelve código de salida 1.

---

## Instalación

Requisitos: Node.js 22 y npm.

```bash
npm ci
cp .env.example .env     # completa las variables que necesites
```

Variables principales (ver `.env.example`):

| Variable | Para qué |
|----------|----------|
| `USE_MOCK_DATA` | `true` (default) = datos mock, sin red. `false` = usa Jira, GitHub y LLM reales |
| `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_BASE_URL` | Modelo que redacta el análisis (`openai`, `gemini` o `anthropic`) |
| `SPECTRA_MODE` | `warn-only` (default) o `strict` |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` | Lectura de HU y comentarios en Jira |
| `GITHUB_TOKEN`, `GITHUB_REPO` | Lectura de PR y ramas, comentarios en PR |
| `FIGMA_TOKEN` | Lectura de frames de Figma |

Si `LLM_API_KEY` está vacía, los agentes usan mock. Si `USE_MOCK_DATA=true`, nada sale a la red.

| `SPECTRA_LLM` | `auto` (default): LLM si hay key y `USE_MOCK_DATA` no es `true`; si no, mock. `mock`: nunca llama al LLM. `real`: exige `LLM_API_KEY` y llama aunque `USE_MOCK_DATA=true`. |
|---|---|

Antes de cualquier LLM real, el texto que sale hacia el LLM y los reportes pasan por redacción de secretos
(tokens `ghp_`/`github_pat_`, `sk-`, `AIza`, claves PEM, asignaciones `password=`, etc.).

Para comprobar la conexión al modelo antes de correr Spectra:

```bash
npm run llm:check
```

Imprime proveedor, modelo y base URL (nunca la key) y dice si la respuesta es JSON válido.

---

## Salidas por ejecución

- `reporte-<etiqueta>.md`: reporte completo (con secretos redactados).
- `flujo-<etiqueta>.html`: recorrido del flujo.
- `casos-<etiqueta>-<tabla>.csv`: una CSV por tabla de casos o escenarios (Excel, Xray, TestRail).
- Con `--publish` en PR: comentario en el PR y check run **Spectra QA** en el commit (`PASS` → success, `WARN` → neutral, `FAIL` → failure). El check requiere `checks: write`.

## Uso

```bash
npm run dev -- --mode pre-dev --hu HU-452
npm run dev -- --mode discovery --branch feature/HU-452-recuperacion --figma "https://www.figma.com/design/<key>/...?node-id=1-2"
npm run dev -- --mode desk-check --hu HU-452 --pr 118
npm run dev -- --mode post-dev --pr 118 --publish
```

Al terminar, en la carpeta de ejecución quedan:

- `reporte-<HU | PR-n | rama>.md`: el reporte completo.
- `flujo-<HU | PR-n | rama>.html`: el recorrido del flujo (abrir en el navegador; necesita internet para
  cargar Mermaid).
- `.spectra/memoria/`: historial para la re-auditoría (no se versiona).

Para ver el diagrama dentro de GitHub, abre el reporte o el comentario del PR: GitHub renderiza Mermaid.

---

## Guía rápida para QA

1. **Empieza por el veredicto** del Quality Gate y la sección *Riesgo global*.
2. **Revisa los hallazgos `critical` primero**, luego `warning`. Cada hallazgo indica a quién va
   (*Mesa con*), qué preguntar y qué propuesta de salida hay.
3. **Usa el Plan de Certificación** como borrador: las 12 secciones vienen en orden. Lo que no pudo
   inferirse aparece como `[PENDIENTE]`; llénalo antes de certificar.
4. **Casos y datos:** los escenarios Dado/Cuando/Entonces y la tabla de datos salen de los criterios de
   la HU (o de la descripción del PR si no hay HU). Son ficticios; no uses datos reales de clientes.
5. **Re-auditoría:** en un PR que se actualiza, mira *Nuevos* y *Resueltos* para saber qué cambió desde
   la última corrida.
6. **Mantén el mapa de módulos:** `skills/test-plan/mapa-modulos.md` define qué archivos pertenecen a qué
   módulo y cuáles son críticos. Si el repo cambia, actualízalo. Un archivo sin módulo aparece como
   *No mapeado*, nunca se oculta.
7. **Las preguntas abiertas son parte del resultado.** Un caso con `[SUPUESTO]` o `[CONFIRMAR]` no está
   listo hasta que PO o DEV respondan.

### Dónde editar el criterio de QA

| Qué quieres cambiar | Archivo |
|---------------------|---------|
| Cómo se audita INVEST y riesgo de producto | `skills/risks/*.md` |
| Escenarios Dado/Cuando/Entonces y datos | `skills/test-plan/generate-cases.md` |
| Regresión, riesgo y casos de regresión | `skills/test-plan/regression-impact.md` |
| Discovery (borrador de HU) | `skills/test-plan/reverse-qa-discovery.md` |
| Módulos y criticidad | `skills/test-plan/mapa-modulos.md` |
| Plan de Certificación (12 secciones) | `skills/test-plan/plan-certificacion.md` |
| Revisión de diseño y funcionalidad | `skills/frontend/*.md` |
| Criterios de aceptación y E2E | `skills/backend/*.md` |

Cambiar una skill cambia lo que el LLM pide y revisa. Ejecuta `npm test` y una corrida en mock después.

---

## Desarrollo

```bash
npm run typecheck   # tsc --noEmit
npm test            # pruebas unitarias (quality gate, mapa de módulos)
npm run build       # compila a dist/
```

Estructura:

```
src/
  index.ts              CLI: parsea flags, ejecuta, guarda reporte y flujo
  orchestrator/         enrutamiento por modo y ejecución de agentes
  agents/               riesgos, test plan, frontend, backend, plan de certificación
  mcp/                  clientes Jira, GitHub y Figma (con fallback mock)
  utils/                LLM, Quality Gate, formatter, flujo, memoria, mapa de módulos
skills/                 criterio de QA en Markdown (lo que el LLM sigue)
tests/                  pruebas con node:test
docs/                   (en el repo objetivo, no aquí)
.github/workflows/
  auditor-qa.yml        Spectra en cada PR hacia qa; publica el reporte en el PR
  ci-cd.yml             build, pruebas y release (push a main)
  spectra-reusable.yml  Spectra como workflow reutilizable (workflow_call) para otros repos
```

### CI/CD

- **AuditorQA** (`auditor-qa.yml`): se ejecuta en PRs hacia `qa`. Necesita los secrets `LLM_API_KEY`,
  `LLM_PROVIDER` y `LLM_MODEL` en el repositorio. Para mock sin LLM, no crees `LLM_API_KEY` o deja `llm_modo: mock`.
- **CI/CD** (`ci-cd.yml`): en push a `main` compila, prueba, empaqueta el artefacto y crea tag y release
  con notas automáticas. No despliega: los jobs de deploy (development → staging → production) se quitaron
  hasta tener un servidor. Para volver a añadirlos hacen falta environments con sus secrets y variables.
- **Spectra reutilizable** (`spectra-reusable.yml`): otros repos (backend, frontend) lo llaman en sus PRs.
  Analiza el PR del repo que llama, publica el reporte en el PR y sube `reporte-PR-*.md` y
  `flujo-PR-*.html` como artefacto `spectra-pr-<n>`.

Ejemplo de workflow en el repo cliente (ej. `.github/workflows/spectra-qa.yml`):

```yaml
name: Spectra QA
on:
  pull_request:
    branches: [qa]
permissions:
  contents: read
  pull-requests: write
  checks: write
jobs:
  spectra:
    uses: stalinriofrio/ecosistema-ia-spectraqa/.github/workflows/spectra-reusable.yml@main
    with:
      pr: ${{ github.event.pull_request.number }}
      # figma: https://www.figma.com/design/<key>/...?node-id=1-2   (opcional, solo frontend)
      # modo_gate: strict                                             (opcional: FAIL bloquea)
      # llm_modo: mock                                                (opcional: auto | mock | real)
    secrets:
      LLM_API_KEY: ${{ secrets.LLM_API_KEY }}
      LLM_PROVIDER: ${{ secrets.LLM_PROVIDER }}
      LLM_MODEL: ${{ secrets.LLM_MODEL }}
      # SPECTRA_READ_TOKEN: ${{ secrets.SPECTRA_READ_TOKEN }}   (solo si Spectra es privado)
      # FIGMA_TOKEN: ${{ secrets.FIGMA_TOKEN }}                 (solo si usas figma)
```

Notas:
- Los secrets `LLM_*` van en el repo cliente. No se pasan a PRs desde forks.
- El repo cliente debe permitir a Actions escribir en PRs (Settings → Actions → Workflow permissions) o el bloque `permissions` ya lo concede.
- Spectra se clona desde `ecosistema-ia-spectraqa@main`. Para fijar otra versión usa el input `spectra_ref`.

---

## Estado actual

- Verificado con datos mock: los 4 modos, el Quality Gate, la re-auditoría, el Plan de Certificación, el
  mapa de módulos, el recorrido del flujo y las pruebas unitarias.
- **Pendiente:** el endpoint de GitHub Models (`https://models.github.ai/inference`) responde `OK` en texto
  plano a cualquier ruta, así que hoy no sirve como proveedor. Verifícalo con `npm run llm:check`.
  Para usar el análisis real, configura un proveedor que devuelva JSON (por ejemplo OpenAI, Gemini o
  Anthropic) con su `LLM_API_KEY`. Mientras tanto, usa el reporte como borrador y revisa a mano.
- Pendiente: integración real con Figma (sin `FIGMA_TOKEN` usa mock) y el trigger de Jira al crear una HU
  (hoy se ejecuta a mano desde la CLI).

## Limitaciones

- Spectra no reemplaza la revisión humana: propone, no aprueba.
- El mapa de módulos y las skills son específicos del repo de referencia (Mini-Checkout v1.0). Para otro
  proyecto, reescribe `mapa-modulos.md` y las reglas de las skills.
- No ejecuta pruebas: sólo planifica y revisa.
