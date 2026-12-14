# MEVRA — Documentación Maestra de Producto, Arquitectura y Diseño

**Última actualización:** 2026-12-14  
**Versión vigente:** `v4.10.1` (`versionCode 4101`)  
**Repositorio:** `https://github.com/gabsvm/IronLog-React`  
**Rama activa:** `feat/repyntra-rp-restructure` (último commit código/release: `f3a4148`)  
**Release APK más reciente:** [`MEVRA-4.10.1.apk`](https://github.com/gabsvm/IronLog-React/releases/download/v4.10.1/MEVRA-4.10.1.apk) (~3.81 MB)

> **Fuente única de verdad:** Este documento consolida el contexto operativo actual del proyecto, la dirección visual aprobada, el historial verificado de hitos completados, las invariantes técnicas no negociables y las skills activas.  
> El estándar de ingeniería compartido sigue en [`AGENTS.md`](../AGENTS.md) (enlazado por [`CLAUDE.md`](../CLAUDE.md)).

---

## 1. Visión y Stack Técnico Actual

**MEVRA** (antes IronLog / GainsLab / Repyntra) es un tracker de entrenamiento de hipertrofia y fuerza **local-first**, gratuito y sin paywalls, modelado alrededor de la metodología **RP Periodization / RP Hypertrophy App**, con soporte PWA + app nativa Android.

- **Frontend:** React + TypeScript (`"strict": true` en `tsconfig.json`) + Vite + Tailwind CSS.
- **Estado y almacenamiento:** Zustand (`lib/store.ts`) + persistencia local resiliente (`localStorage` / IndexedDB vía `utils/db.ts`).
- **Backend / Sync:** Firebase Auth + Firestore (migración V1 → V2 con colecciones por sesión y secciones, verificado con `firestore.rules`).
- **Móvil:** Capacitor 8 + Android SDK 36 (`android/`).
- **Tests:** Vitest (`168` archivos / `937` tests unitarios e integración pasando en `v4.10.1`) + Playwright (E2E/visual) + reglas Firestore.

---

## 2. Dirección Visual Vigente (Design System MEVRA)

Toda evolución UI futura debe respetar esta identidad ya aprobada:

### Paleta y Superficies (`index.css`)
- **Dark mode (principal, estilo RP plano sin ruido):**
  - `--surface-app`: `#050506` (`5 5 6`)
  - `--surface-base`: `#0e0e10` (`14 14 16`)
  - `--surface-raised`: `#17171a` (`23 23 26`)
  - `--surface-elevated`: `#212125` (`33 33 37`)
  - Bordes: `--border-subtle` `#2a2a2e`, `--border-strong` `#34343a`
  - Texto: `--text-primary` `#f2f2f2`, `--text-secondary` `#a8a8b0`, `--text-muted` `#8a8a92`
- **Light mode:** Paleta tonal cálida (`#f4f4ee` app, `#fffefa` base, `#f1f3ec` raised, `#e6e9df` elevated, `#535e4e` muted con contraste `>= 5:1`).
- **Acento dinámico activo (`primary-500`):**
  - Tema por defecto **RP Lime `#C4F13A`** (`196 241 58`), más temas seleccionables (`ocean`, etc.).
  - **Regla estricta:** Todo estado seleccionado, CTA primario, chip de ajuste positivo o acento de modal usa **`primary-500`** (nunca colores duros como rojo RP en controles principales).

### Tipografía, Espaciado y Ergonomía
- **Fuente:** `Inter Variable` subset `latin` (`styles/inter-latin.css`, `48.26 KB`) + `tabular-nums` en contadores, pesos, reps y timers.
- **Radios y bordes:** `--shape-card-radius: 8px`, `--shape-segment-radius: 6px`; evitar tarjetas anidadas innecesarias, gradientes decorativos, glows o emojis como iconos.
- **Targets táctiles:** `>= 44px` en acciones clave móviles (`min-h-[44px]`).
- **Iconos:** Sistema unificado SVG vía `components/ui/Icon.tsx` (Lucide).
- **Marca:** Logotipo *Volume Strata M* en iconos/splash y copy bajo marca **MEVRA**.

### Jerarquía de Capas (`z-index`) — Crítico en Móvil
- `WorkoutViewImpl` define un contenedor raíz con **`z-30`**.
- La barra inferior `<nav>` (`components/layout/Layout.tsx`) vive en **`z-40`** en la raíz de la app.
- El dock flotante del Rest Timer (`components/ui/restTimer/RestTimerActive.tsx`) usa **`z-sheet`**.
- **Regla obligatoria:** Cualquier modal o bottom-sheet invocado dentro de `WorkoutViewImpl` (como `FeedbackModal` o `RpFeedbackSheet`) **DEBE montarse mediante `createPortal(..., document.body)` con `z-[90]`** y padding `env(safe-area-inset-bottom)` para no quedar atrapado ni tapado por la barra `<nav>` o el Rest Timer.

### Flujo UX de Entreno y Feedback (Paridad RP Actual)
1. **Tarjetas de ejercicio limpias:** Sin barras inline de agujetas ni de dolor articular ni badges `● RP`; solo mostrar el chip `+N RP` / `-N RP` cuando existe delta aplicado en la semana actual.
2. **Rest Timer:** Dock flotante sobre la lista con calificación rápida (`Fácil` / `OK` / `Duro`) y accesos `-10s` / `+30s` / saltar.
3. **Check-in único al terminar:** Al pulsar **Terminar** (`handleConfirmFinish`), si la sesión es elegible (mesociclo activo, no deload, no freestyle/detached, no KONG) y tiene músculos pendientes, se abre **un único `FeedbackModal` consolidado por músculo** montado en Portal `z-[90]`, con:
   - Contador de progreso en header (`Semana X · N de M músculos`) y pestañas con acento activo `primary-500` + check `✓`.
   - 4 bloques compactos por músculo: Dolor articular por ejercicio (`Ninguno / Bajo / Moderado / Mucho dolor`), Agujetas (desde la 2.ª exposición real en el mesociclo), Bombeo (`Bajo / Moderado / Brutal` con `sr-only` completos) y Volumen (`Poco / Óptimo / Al límite / Demasiado`).
   - Footer de 2 zonas: `Omitir` a la izquierda + **1 CTA primario contextual** a la derecha (`Siguiente (<músculo>) →` → `Guardar`).
   - *Nota técnica:* `RpFeedbackSheet.tsx` permanece compilado como componente lazy disponible si alguna vista futura lo solicita, pero **no se auto-dispara** entre ejercicios.

---

## 3. Trabajo Ya Completado y Verificado

- **`v4.4.0` — Rebranding a MEVRA:** Identidad *Volume Strata M*, iconos adaptativos, splashes y textos.
- **`v4.5.0`–`v4.8.0` — Motor RP Periodization & RP 2.0:**
  - Fases multi-mesociclo (`hyp_1`, `hyp_2`, `metabolite`, `resensitization`) con RIR dinámico semanal (`getTargetRirForWeek`), clamping ±1/±2 (`getRpRatingClamp`), prioridades musculares (`emphasize` / `grow` / `maintain`) y guardrails Anti-Volume Trap.
  - Ranking y métricas SFR por ejercicio (`mevra_exercise_sfr_v1`) y progresión bodyweight (`v4.6.0`).
  - Edición completa de ejercicios con propagación en vivo (`v4.6.1`) y fix de colapso de repeticiones en cargas ligeras (`v4.8.1`).
- **`v4.9.0` — Paridad Visual RP:** Declutter de la vista de entreno y matriz `MuscleGroupStatsMatrix` semanal por grupo muscular.
- **`v4.9.1`–`v4.9.2` — Paquetes 1–3 de Performance, TypeScript Estricto y APK Slim:**
  - `WeakMap` O(1) en resolución de ejercicios, corte de re-renders en `WorkoutView`/`SetRow`, virtualización de `ExercisesView`, worker de stats optimizado, Auth lazy hint `il_auth_hint`, SW Cache-First en `/assets/*`.
  - Mutex y serialización en `dirtySyncState`, `offlineSyncQueue`, `syncService` e hidratación inicial en nube.
  - `"strict": true` con `0` errores en `tsconfig.json`, subsetting de `Inter Variable` (`latin`), eliminación de `!important` de lógica en CSS y adelgazamiento del APK de `~25 MB` a `~3.81 MB`.
- **`v4.10.0` — Sistema 1:1 de Autoregulación Multifrecuencia (`rpFeedbackEngine.ts`):**
  - Aislamiento por día y músculo (`MUSCLE@dX`, p. ej. `CHEST@d0` vs `CHEST@d3`) compatible hacia atrás con claves legacy.
  - **Smarter Set Programming** (`distributeMuscleSetDelta` y `resolveDaySlotTargets`) heredando split previo y marcando series nuevas con `isAddedRpSet` (`{targetRir} RIR` como placeholder) y `rpSetDelta` (sin inflar la plantilla base al actualizar template).
  - Corrección de 14 bugs auditados: escala invertida en `utils/weeklyReport.ts`, filtrado de warmups en `getLastLogForExercise`, auto-deload de 3 semanas en `resensitization` (`isRpAutoDeloadWeek`), migración única `il_rp_enabled_migrated_v1`, sync en nube de `exerciseSfrHistory` dentro de `config`, visibilidad en **Home** (`+N RP` / `-N RP`), **Resumen post-entreno** (`Adaptación RP · Próxima exposición`) y **Historial** (`Feedback RP`).
- **`v4.10.1` — Unificación UX del Feedback + Portal `z-[90]` (Impeccable Visual Audit):**
  - Eliminado el popup redundante entre ejercicios y el badge `● RP` de tarjetas.
  - `FeedbackModal` migrado a Portal `document.body` (`z-[90]`), tabs con acento activo, botones compactos `min-h-[44px]` y footer limpio (`Omitir` + 1 CTA contextual).

---

## 4. Invariantes Técnicas NO NEGOCIABLES

1. **Prefijos de almacenamiento local (`localStorage` / `db`):** Nunca renombrar ni eliminar `il_*`, `ironlog_*`, `mevra_*`, `repyntra_*` en `services/localDataReset.ts`, `utils/emergencyBackup.ts`, `utils/mesoDraft.ts`, `context/AppContext.tsx` y `lib/store.ts`.
2. **Compatibilidad de backups y Firestore V2:** Preservar el esquema `GainsLabBackupV1` (`services/backupService.ts`) y los adaptadores de `services/cloudLogsV2.ts` / `services/cloudSectionsV2.ts`.
3. **Reglas de Firestore (`firestore.rules`):** `users/{uid}` tiene allowlist estricta en `userAllowedKeys()` y las sesiones V2 validan `SESSION_DOC_KEYS`.
   - Nunca escribir nuevas claves top-level en Firestore sin desplegar `firestore.rules` siguiendo [`docs/FIREBASE_MANUAL_STEPS.md`](FIREBASE_MANUAL_STEPS.md).
   - `Log.sessionFeedback` es local-only (recortado por `projectSessionDoc` en V2) y `exerciseSfrHistory` se guarda anidado dentro de `config` (`data.config is map`).
4. **i18n estricto:** Usar siempre `pickLang(lang, { es, en })` o entradas en `constants/translations.*.ts`; prohibidos ternarios `lang === 'es' ? ... : ...`.
5. **Contratos de tests existentes:** No romper assertions de `tests/unit/finishFlow.spec.ts`, `tests/unit/rpPolishV47.test.tsx`, `tests/unit/rpRatingPolishV46.test.tsx`, `tests/unit/rpFeedback1to1.test.tsx` ni `tests/unit/cssLayers.test.ts`.
6. **Presupuestos de bundle:** Mantener `npm run verify` y `bundle:report` (`docs/BUNDLE_REPORT.md`) dentro de presupuesto usando `React.lazy` para modales/vistas secundarias.
7. **Entorno Android en esta PC:** En este equipo conviven JDK 17 (`C:\Users\Gabriel\.gradle\jdks\eclipse_adoptium-17-amd64-windows.2`) y Android Studio JBR 25 (`C:\Program Files\Android\Android Studio\jbr`). Como Gradle 8.14 falla compilando Groovy bajo JDK 25 y `capacitor-android` requiere Java 21, calentar scripts con JDK 17 (`gradlew.bat help --no-daemon`) y luego correr `gradlew.bat assembleRelease` con `JAVA_HOME` apuntando al JBR hasta instalar un JDK 21 dedicado.

---

## 5. Pendientes / Backlog Opcional (Solo bajo pedido)

- [ ] Validar en dispositivo físico el flujo completo de `v4.10.1` (cierre de sesión → `FeedbackModal` Portal `z-[90]` → `SessionSummaryView` → proyección de la semana siguiente en Home y `SessionBuilder` → `HistoryDetailView`).
- [ ] Mergear la rama `feat/repyntra-rp-restructure` hacia `main` cuando el propietario decida cerrar ciclo.
- [ ] Aplicar `unslop-visual-audit` / `impeccable-visual-audit` en otras pantallas secundarias que aún tengan fricción visual.
- [ ] Descomposición gradual opcional de archivos grandes (`RpGuideView.tsx`, `ExerciseDetailModal.tsx`, `WorkoutMain.tsx`, `FeedbackModal.tsx`, `useWorkoutController.ts`).
- [ ] Instalar JDK 21 en Windows para simplificar la compilación Gradle directa en un solo paso.

---

## 6. Skills Activas y Protocolo de Trabajo

Las skills de calidad visual y de ingeniería configuradas en Antigravity para este proyecto son:

| Skill | Cuándo usarla | Referencia / Respaldo |
|---|---|---|
| **`impeccable-visual-audit`** + **`impeccable`** | Auditorías de placing, capas (`z-index`), jerarquía, espaciado y reducción de ruido con gate obligatorio `@2x` ANTES/DESPUÉS antes de editar código. | `https://github.com/gabsvm/impeccable-visual-audit` |
| **`unslop-visual-audit`** + **`unslop`** | Detección y limpieza de señales "AI slop" (gradientes, glows, texto degradado, espaciado irregular, copy genérico) con dirección de producto y gate `@2x` ANTES/DESPUÉS. | `https://github.com/gabsvm/unslop-visual-audit` |
| **`verification-before-completion`** | Obligatoria antes de afirmar que un cambio o release está listo (`npm run verify` en exit `0`). | Skill instalada |
| **`systematic-debugging`** | Ante cualquier fallo de runtime, sync o regresión de tests. | Skill instalada |
| **`frontend-testing`** / **`vercel-react-best-practices`** / **`modern-web-guidance`** | Tests RTL/Vitest y buenas prácticas modernas de HTML/CSS/React. | Skills instaladas |

---

## 7. Documentos Conservados en `docs/`

- `docs/MEVRA_MASTER.md` — Este documento maestro.
- `docs/BUNDLE_REPORT.md` — Reporte autogenerado por `npm run bundle:report`.
- `docs/FIREBASE_MANUAL_STEPS.md` — Pasos manuales de emulador/reglas/admin claims para el dueño.
- `docs/legal-drafts/` — Borradores EN/ES de privacidad y eliminación de cuenta para Play Store.
