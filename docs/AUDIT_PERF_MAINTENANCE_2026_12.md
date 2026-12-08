# MEVRA / IronLog-React — Auditoría Completa de Performance y Mantenibilidad

**Fecha de auditoría:** 2026-12-07  
**Versión base auditada:** `v4.9.0` (`versionCode 490`, commit `c9dee19`, rama `feat/repyntra-rp-restructure`)  
**Huella del codebase:** `341` archivos fuente no-test (`~69,695` LOC) + `200` archivos de test (`165` unit, `32` E2E, `17` visual, `7` integration, `1` Firestore rules).

---

## Baseline Medido (Antes de optimizaciones)

| Métrica | Valor base |
|---|---|
| Entry chunk (`index`) | `243.29 KB` raw / `76.14 KB` gzip (presupuesto `85.06 KB`) |
| Critical precache total | `193.51 KB` gzip (presupuesto `204.59 KB`) |
| Lazy precache total | `853.09 KB` gzip |
| `MEVRA-4.9.0.apk` | `26,233,596` bytes (`25.02 MB`) |
| `public/kinetic-demo/` | `14` archivos (`12.12 MB` raw; `10.92 MB` MP4 + `1.20 MB` fuentes/generador sin usar en app) |
| `public/assets/templates/tokita/` | `8` PNGs sin comprimir (`10.38 MB`) |
| Suite Vitest (`165` archivos / `921` tests) | `~93.8 s` (`environment 331 s` / `setup 82 s` con `jsdom@30` global) |
| `npx tsc --strict --noEmit` | `96` errores en `23` archivos (`66%` en `4` archivos; `0` `@ts-ignore`) |

---

## Invariantes Críticas — **NO TOCAR / NO ROMPER**

- Prefijos de almacenamiento local (`il_*`, `ironlog_*`, `mevra_*`, `repyntra_*`) en `services/localDataReset.ts`, `utils/emergencyBackup.ts`, `utils/mesoDraft.ts`, `context/AppContext.tsx`, `lib/store.ts` (renombrarlos borraría datos existentes de usuarios).
- Compatibilidad de backups `GainsLabBackupV1` en `services/backupService.ts`, `services/autoBackup.ts`, `services/driveBackup.ts`.
- Rutas de migración V1→V2 en Firestore (`services/cloudLogsV2.ts`, `services/cloudSectionsV2.ts`, `services/cloudCollectionSync.ts`).

---

## Paquete 1 — Alto Impacto (Rendimiento Real + APK Ligero + Sync Blindado + Iconos)

**Estado:** `[x] Completado y verificado (2026-12-07)`

### Checklist Paquete 1
- [x] **1.1 Cache `WeakMap` O(1) en `resolveExerciseId` / `exerciseIdGroup` / `mergeSignature`:**
  - `utils/exerciseLibrary.ts`: `WeakMap<readonly ExerciseDef[], Map<string, ExerciseDef>>` + `WeakMap<readonly ExerciseDef[], Map<string, string>>` + export `getExerciseByIdMap`. Evita construir un `Map` de 284 entradas en cada llamada (`O(L×Ex×E)` y `O(E²)`).
  - `utils/exerciseHistoryIndex.ts`: cachear `mergeSignature(library)` vía `WeakMap`.
  - `utils/rpExerciseCues.ts:221`: usar `exById.get(exId)` en lugar de `exercises.find(...)`.
- [x] **1.2 Registrar 5 iconos faltantes en `components/ui/Icon.tsx`:**
  - `ChevronsDown`, `CornerRightDown`, `CircleDot`, `Triangle`, `Crosshair` usados en `components/ui/ExerciseDetailModal.tsx:69-70`.
- [x] **1.3 Cortar cascada de re-renders en `App` / `Layout` / `QuickStartSheet` / `WorkoutView` / `WorkoutMain` / `SetRow`:**
  - `App.tsx`, `hooks/useShortcutLaunch.ts`, `components/app/AppViews.tsx`, `components/app/AppBanners.tsx`: suscribirse solo a `hasActiveSession` (`Boolean`) y `activeSessionName` (`?.name ?? null`), leyendo `useStore.getState().activeSession` dentro de handlers.
  - `components/layout/Layout.tsx`: callbacks estables `useCallback` para `NavBtn`, remover preloads agresivos (`ProfileSheet` -> `defaultTemplates` `403 KB`, `ExercisesView` -> `vendor-charts` `178 KB`) y sumar `view === 'exercises'` a `isVirtualized`.
  - `components/home/QuickStartSheet.tsx`: early return `if (!props.open) return null;` antes de suscribirse a Zustand.
  - `views/WorkoutView.tsx`: suscribirse a `activeSession.exercises` solo cuando `reorderOpen` sea `true`, montar `<ReorderExercisesSheet>` solo abierto, memoizar `handleOpenReorder`.
  - `views/workout/useWorkoutViewState.ts`: estabilizar `sortableItems` por firma primitiva de IDs y `handleSwapExerciseOrder` con `useStore.getState()`.
  - `views/workout/WorkoutMain.tsx` + `useSortableExerciseCardState.tsx`: eliminar los 3 closures inline (`onAnswerSoreness`, `onMoveUp`, `onMoveDown`) en `<SortableExerciseCard>` pasando `exerciseIndex`, `canMoveUp`, `canMoveDown`, `onSwapExerciseOrder` y `onAnswerMuscleSoreness` estables (manteniendo retrocompatibilidad).
  - `components/workout/exerciseCard/ExerciseCardExpanded.tsx`: montar `<ExerciseCardMenu>` solo cuando `openMenuId === ex.instanceId`.
  - `components/workout/setRow/SetRowStandard.tsx`: montar `<SetRowActionMenu>` solo cuando `menuOpen` es `true` con `onClose` memoizado (evita `useLayoutEffect`/`useEffect` en cada tecla).
- [x] **1.4 Virtualizar `ExercisesView` y optimizar `StatsView`:**
  - `views/exercises/ExercisesListMode.tsx`, `views/ExercisesView.tsx`, `views/exercises/useExercisesViewState.tsx`, `views/exercises/ExercisesDialogs.tsx`: `Virtuoso`, `useDeferredValue(searchQuery)`, `getExerciseByIdMap` O(1), `Row` en `useCallback`, y `React.lazy` para `ExerciseDetailModal`.
  - `utils/statsOverview.ts`, `hooks/stats.worker.ts`, `hooks/useStatsWorker.ts`, `views/stats/useStatsData.ts`, `views/stats/StatsOverviewTab.tsx`: `setTypeDist` calculado dentro del worker, `return` temprano en cache hit exacto de `statsCache.readOverview` / `readChart`, `exerciseMetaById` O(1) en `prHistory`, diferimiento de `selectedExerciseInsight` / `repMaxRows` / `exercisePlateaus` / `sfrRanking` a `activeTab === 'progress'`, `overviewPills`/`doughnutData` memoizados y `DOUGHNUT_OPTIONS` constante.
- [x] **1.5 Lazy admin en Profile, arranque Auth/Bootstrap y SW Cache-First:**
  - `components/profile/sections/TrainingSection.tsx` (`AdminTemplateManager`) & `AdvancedSection.tsx` (`AdminControlPanel`): `React.lazy` para que usuarios no-admin no carguen `defaultTemplates` (`403 KB`).
  - `context/AuthContext.tsx`: hint `il_auth_hint` (`'signed_in' | 'signed_out'`) en `localStorage` para omitir la descarga de `vendor-firebase-auth` a invitados declarados y adjuntar listener on-demand al loguearse.
  - `context/app/useAppBootstrapEffects.ts`: refs anti doble-fetch para `global_templates` / `global_exercises` + TTL cache local de 24h en `db` (`il_global_exercises_fetched_at_v1`) para `global_exercises`.
  - `public/sw.js`: Cache-First para `/assets/*` con hash inmutable (0 revalidaciones en red tras hit) y `event.waitUntil(Promise.all([self.clients.claim(), ...]))` en `activate`.
- [x] **1.6 Corregir 4 condiciones de carrera en Cloud Sync:**
  - `services/dirtySyncState.ts`: serializar `list`/`mark`/`clear` vía cadena de promesas (`enqueueOp`).
  - `services/offlineSyncQueue.ts`: serializar lecturas y mutaciones vía cadena de promesas (`enqueueQueueOp`).
  - `services/syncService.ts`: mutex `activeFlush` en `flushQueue`.
  - `context/app/useInitialCloudDownload.ts`: `inFlightUidRef` + lectura de estado fresco vía `latestLocalStateRef` tras completar `downloadState`.
  - `context/app/useCloudUploads.ts`: `try/catch` en llamadas `syncService.uploadState` para evitar `unhandledrejection` offline.
- [x] **1.7 Adelgazamiento del APK (`26.2 MB` → `~4–5 MB` estimados tras recompilar):**
  - Convertidos 8 PNGs en `public/assets/templates/tokita/` a `.webp` (`10,378.6 KB` → `1,249.4 KB`) y actualizado `data/defaultTemplates.ts:335`.
  - Movidos 13 archivos fuente/fuentes de `public/kinetic-demo/` (excepto `.mp4`) a `tools/kinetic-demo/` y actualizado `scripts/render-kinetic-video.mjs`.
  - Excluidos `*.mp4` y `screenshot-*.png` del APK en `android/app/build.gradle:37` (`ignoreAssetsPattern`).
  - Eliminados 14 archivos muertos `public/assets/branding/repyntra-*` (`483.3 KB`).

---

## Paquete 2 — Mantenibilidad de Alto ROI

**Estado:** `[x] Completado y verificado (2026-12-07)`

### Checklist Paquete 2
- [x] **2.1 Acelerar suite Vitest (`96.71 s` → `72.79 s`, `environment 331 s` → `219.91 s`):**
  - `vitest.config.ts` + `tests/setup.ts`: usar `environment: 'node'` por defecto y `environmentMatchGlobs` (`jsdom` para `tests/unit/**/*.test.tsx` + `// @vitest-environment jsdom` en 20 `.test.ts`/`.spec.ts` con DOM/storage), y diferir `@testing-library/jest-dom/vitest` / `@testing-library/react` cuando `document !== 'undefined'`; guard `typeof window !== 'undefined'` en `utils/db.ts`.
- [x] **2.2 Activar TypeScript `strict: true` (`96` errores → `0` errores):**
  - Resueltos todos los errores estrictos en `context/app/*`, `components/ui/ExerciseDetailModal.tsx`, `components/onboarding/wizard/*`, `components/workout/*`, `views/workout/*`, `views/home/HomeMesosView.tsx`, `views/stats/StatsExercisePicker.tsx`, `hooks/useWorkoutController.ts`, `services/SessionBuilder.ts`, `scripts/validate-rp-templates.ts` y tests; exportado `IconName` en `components/ui/Icon.tsx` y activado `"strict": true` en `tsconfig.json`.
- [x] **2.3 Eliminar parches CSS de lógica de negocio (`styles/app-polish.css`):**
  - Condicional KONG (`#tut-meso-duration`, `#tut-meso-deload`, `#tut-meso-edit`) movido a JSX en `views/home/HomeMesoSettingsModal.tsx`; icono `#tut-settings-btn` actualizado en `views/home/HomeTopSection.tsx`; `dragEnabled={false}` movido a `views/workout/WorkoutMain.tsx`; eliminados los 3 bloques `!important` de `styles/app-polish.css` (actualizado `tests/unit/cssLayers.test.ts`).
- [x] **2.4 Reparar 4 claves i18n corruptas + borrar código/CSS muerto:**
  - Eliminadas las 4 claves corruptas sin uso (`copy.landing.textZinc500Hover`, `copy.landing.bgPrimary600Text`, `copy.appearanceSection.textMutedHoverText`, `copy.appearanceSection.bgSurfaceElevatedText`) en `constants/translations.en.ts` y `constants/translations.es.ts`, y actualizado `landing.appVersion` a `"v4.9 Professional"`.
  - Eliminados archivos huérfanos verificados (`components/workout/ExerciseCardStats.tsx`, `views/home/HomeHeroCard.tsx`) y CSS muerto en `index.css` (`.glass-island`, `.premium-hero*`, `.premium-filter-pill*`, `.premium-section-heading`, `.premium-quiet-row`, `-102` líneas). Se conserva `ExerciseVolumeLine.tsx` (cubierto por `tests/unit/exerciseVolumeLine.test.tsx`).

---

## Paquete 3 — Pulido Incremental y Deuda Estructural (Opcional)

**Estado:** `[x] Completado y verificado (2026-12-07)`

### Checklist Paquete 3
- [x] **3.1 Subconjuntos de fuentes Inter (`-170.26 KB` raw / `-162.11 KB` lazy gzip):** Creado `styles/inter-latin.css` con el único `@font-face` subset `latin` (cubre EN + ES completo `áéíóúüñ¡¿€`) e importado en `index.tsx:5` (actualizado orden documentado en `tests/unit/cssLayers.test.ts`); solo se emite `inter-latin-wght-normal-*.woff2` (`48.26 KB`).
- [x] **3.2 Reducir tamaño de entry chunk y `GuidelinesModal`:** `RpGuideView` cargado bajo demanda vía `React.lazy` + `Suspense` en `views/home/GuidelinesModal.tsx` (`RpGuideView` separado en chunk lazy `180.64 KB` raw / `54.40 KB` gzip; actualizado `tests/unit/rpGuideView.test.tsx`), helpers ligeros en `programs/kong/constants.ts`, y carga diferida en `App.tsx`, `components/app/AppViews.tsx`, `AppModals.tsx` y `views/home/useHomeViewState.ts`.
- [x] **3.3 Worker de Timer lazy y WakeLock:** Web Worker en `hooks/useTimer.ts` instanciado bajo demanda solo al iniciar el primer descanso con `URL.revokeObjectURL` inmediato; corregida la carrera async en `context/app/useThemeAndWakeLock.ts`.
- [x] **3.4 Redundancias en Firestore V2 y caché local:**
  - `userData` reenviado a `ensureMigrated` en `services/cloudCollectionSync.ts`, `cloudLogsV2.ts` y `syncService.ts` (evita relecturas redundantes de `users/{uid}`).
  - Subidas V2 paralelizadas con `Promise.all` y eliminados pases redundantes de `JSON.parse(JSON.stringify(...))` en `syncService.ts`, `cloudCollectionSync.ts` y `offlineSyncQueue.ts`.
  - Throttle ligero con `AUTO_BACKUP_LAST_AT_KEY` (`il_auto_backup_last_at_v1`) en `services/autoBackup.ts` + test en `tests/unit/autoBackup.test.ts`.
- [x] **3.5 Consistencia ESLint, utilidades duplicadas, `useAppPreferences`, Android & limpieza repo:**
  - Reglas core (`no-debugger`, `no-dupe-keys`, `no-duplicate-case`, `no-unreachable`, `no-constant-binary-expression`, `no-self-assign`) en `eslint.config.js` y cobertura ampliada a `types.ts`, `utils.ts`, `constants.ts` en `package.json` (corregido `void lang` inalcanzable en `utils/mesoDraft.ts` y deps en `useHomeViewState.ts`).
  - Consolidado `hooks/useEscapeKey.ts` en 6 componentes, añadidos `getCompletedWorkingSets` en `utils/trainingMetrics.ts` y `roundWeightStep` en `utils/units.ts`.
  - Migrados consumidores `lang`-only (`AppBanners.tsx`, `SharedCsvImport.tsx`, `ProLock.tsx`, `ProfileSheet.tsx`) a `useAppPreferences()`.
  - Descomposición gradual de componentes grandes (`RpGuideView.tsx`, `ExerciseDetailModal.tsx`, `WorkoutMain.tsx`, `FeedbackModal.tsx`, `useWorkoutController.ts`) dejada registrada como deuda incremental opcional.
  - Android/Native hygiene: `resourceConfigurations += ["en", "es"]` en `android/app/build.gradle`, `try/catch` en `ToneGenerator` y poda >24h de `cacheDir/shared` en `NativeBridgePlugin.java`; se mantiene `gainslab-release.keystore` en su ubicación actual para no romper la firma local configurada en `android/local.properties`.
  - Repo hygiene: 12 reportes `docs/AUDIT_FOLLOWUP*.md` archivados en `docs/archive/`, eliminado `golden-six-revisited.firebase-seed.json` sin uso, imports type-only en `ProgressChart.tsx` / `SymmetryRadar.tsx` (`'chart.js'`), y nuevo `tests/unit/rpTemplatesValidation.test.ts` ejecutado en `npm run verify`.

---

## Registro de Resultados por Paquete

### Paquete 1 — Completado y verificado (2026-12-07)
- **`npm run verify` completo (exit 0):** `check-no-secrets`, `npm run lint`, `npm run build:strict`, `vitest run` (**`166 passed (166)` archivos, `926 passed (926)` tests** en `96.71 s`), `validate-kong`, `bundle:report`.
- **Bundle Report post-Paquete 1:** `entry gzip 76.85 KB | critical gzip 194.41 KB | lazy gzip 855.65 KB → WITHIN BUDGET`. (`AdminControlPanel` ahora separado en su propio chunk lazy `AdminControlPanel-BiGv3-Me.js` `2.30 KB` gzip, y el boot normal ya no precarga `ProfileSheet`/`ExercisesView` ni `defaultTemplates`/`vendor-charts` ni `vendor-firebase-auth` en invitados.)
- **Reducción de assets estáticos y APK:**
  - `Tokita*.png` → `.webp`: `10,378.6 KB` → `1,249.4 KB` (`-9,129.2 KB`, ~88% menos).
  - Generador `kinetic-demo` movido a `tools/kinetic-demo/`: `~1.20 MB` retirados de `public/` y `dist/`.
  - `repyntra-*` huérfanos eliminados: `-483.3 KB`.
  - `*.mp4` (`10.92 MB`) y `screenshot-*.png` excluidos del empaquetado APK en `android/app/build.gradle`.
- **Tests añadidos/actualizados:** nuevo `tests/unit/perfAndSyncHardening.test.ts` (`4` tests), nuevo test Cache-First en `tests/unit/swOffline.test.ts` (`14` tests), y ajustes mínimos de aislamiento/Suspense en `tests/unit/deleteAccountContext.test.tsx`, `tests/unit/unifiedSheet.test.tsx`, `tests/unit/exerciseFullEdit.test.tsx` y `tests/unit/statsScopeControl.test.tsx`.

### Paquete 2 — Completado y verificado (2026-12-07)
- **`npm run verify` completo (exit 0):** `check-no-secrets`, `npm run lint`, `npm run build:strict` (`eslint` a11y + `tsc` con `"strict": true` + `vite build` + `generate-sw-precache`), `vitest run` (**`166 passed (166)` archivos, `926 passed (926)` tests**), `validate-kong`, `bundle:report`.
- **Vitest más rápido:** duración total **`72.79 s`** (vs `96.71 s` post-Paquete 1, `-24.7%`; `environment` total bajó de `331 s` a `219.91 s` y `setup` de `82 s` a `62.82 s`).
- **TypeScript estricto activo:** `"strict": true` en `tsconfig.json` pasando `tsc --noEmit` y `npm run build` con **`0` errores** (desde `96` errores base).
- **Bundle Report post-Paquete 2:** `entry gzip 76.87 KB | critical gzip 193.27 KB | lazy gzip 855.71 KB → WITHIN BUDGET` (`dist/assets/index-_3HD9Mh9.css` `135.42 KB` raw / `22.72 KB` gzip; `critical gzip` bajó de `194.41 KB` a `193.27 KB`, `-1.14 KB`).
- **Higiene de código y CSS:** eliminados 3 parches `!important` de lógica de negocio en `styles/app-polish.css`, 2 archivos muertos (`components/workout/ExerciseCardStats.tsx`, `views/home/HomeHeroCard.tsx`), 102 líneas de CSS muerto en `index.css`, y 4 claves i18n corruptas sin uso en `constants/translations.en.ts` / `translations.es.ts` (con `landing.appVersion` en `"v4.9 Professional"`).

### Paquete 3 — Completado y verificado (2026-12-07)
- **`npm run verify` completo (exit 0):** `check-no-secrets`, `npm run lint` (con reglas core + `types.ts`, `utils.ts`, `constants.ts`), `npm run build:strict` (`eslint` a11y + `tsc` `"strict": true` + `vite build` + `generate-sw-precache`), `vitest run` (**`167 passed (167)` archivos, `930 passed (930)` tests** en **`79.92 s`**), `validate-kong`, `bundle:report`.
- **Bundle Report post-Paquete 3:** **`entry gzip 75.93 KB | critical gzip 191.94 KB | lazy gzip 693.60 KB → WITHIN BUDGET`** (`lazy gzip` bajó `-162.11 KB` desde `855.71 KB` gracias a `styles/inter-latin.css`, donde solo se emite `inter-latin-wght-normal-*.woff2` `48.26 KB` frente a `218.52 KB` base de fuentes; `index.css` bajó a `133.77 KB` raw / `22.31 KB` gzip; `RpGuideView` quedó aislado en su chunk lazy de `180.64 KB` raw / `54.40 KB` gzip).
- **Runtime & Sync V2 & Hygiene:** `hooks/useTimer.ts` con Worker lazy, `useThemeAndWakeLock.ts` sin carrera async, `userData` compartido en `cloudCollectionSync.ts` / `cloudLogsV2.ts` / `syncService.ts` + subidas V2 en `Promise.all`, throttle ligero `AUTO_BACKUP_LAST_AT_KEY` en `services/autoBackup.ts`, `hooks/useEscapeKey.ts`, `getCompletedWorkingSets` (`utils/trainingMetrics.ts`), `roundWeightStep` (`utils/units.ts`), 4 consumidores migrados a `useAppPreferences()`, type-only imports de `chart.js`, `resourceConfigurations += ["en", "es"]` y blindaje en `NativeBridgePlugin.java`, 12 reportes `AUDIT_FOLLOWUP*.md` archivados en `docs/archive/`, `golden-six-revisited.firebase-seed.json` eliminado, y `tests/unit/rpTemplatesValidation.test.ts` añadido. (`gainslab-release.keystore` conservado localmente para no romper `android/local.properties`.)
- **APK final (`v4.9.1`, `versionCode 491`, firmada con JDK 21):** `MEVRA-4.9.1.apk` pesa **`4,297,808` bytes (`4.10 MB`)** frente a **`26,233,596` bytes (`25.02 MB`)** de `MEVRA-4.9.0.apk` (**`-83.6%`**, `-20.92 MB`).

