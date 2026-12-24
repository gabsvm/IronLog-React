# HANDOFF — Retomar sesión en MEVRA (`v4.11.1`)

Usa este archivo para arrancar un chat nuevo limpio con todo el contexto exacto sin arrastrar historial inflado.

---

## 1. Foto del estado actual
- **Workspace:** `C:\Dev\IronLog-React`
- **Rama:** `feat/repyntra-rp-restructure` (`v4.11.1` / `versionCode 4111`, dirección visual **MEVRA Strata** + optimizaciones de rendimiento, persistencia y `AppActionsContext`)
- **Último APK publicado:** https://github.com/gabsvm/IronLog-React/releases/tag/v4.11.1
- **Estado de checks (`npm run verify`):** `exit 0` · ESLint + a11y (`0` errores) · `tsc --strict` (`0` errores) · **168/168 archivos** (**938/938 tests**) · KONG OK · `entry gzip 79.18 KB | critical gzip 194.17 KB | lazy gzip 701.49 KB`

## 2. Qué leer primero en la nueva sesión
1. [`HANDOFF.md`](HANDOFF.md) (este resumen).
2. [`docs/MEVRA_MASTER.md`](docs/MEVRA_MASTER.md) (dirección visual vigente, invariantes, historial `v4.4`→`v4.10.1`, pendientes y skills).
3. [`AGENTS.md`](AGENTS.md) (estándar de ingeniería proporcional).

## 3. Reglas clave que no se pueden olvidar
- **Visual & Capas (`z-index`):** Superficies dark planas (`#050506` / `#0e0e10` / `#17171a` / `#212125`), acento dinámico **`primary-500`** (RP Lime `#C4F13A` por defecto), cero glows/gradientes decorativos. Cualquier modal o sheet abierto desde `WorkoutViewImpl` (`z-30`) **DEBE** ir con `createPortal(..., document.body)` en **`z-[90]`** para quedar arriba de `<nav>` (`z-40`) y `RestTimerActive` (`z-sheet`).
- **Feedback RP:** Unificado al pulsar **Terminar** vía `FeedbackModal` consolidado por músculo (cero popups entre ejercicios, tarjetas solo muestran chip `+N RP` / `-N RP`), motor multifrecuencia `MUSCLE@dX` en `utils/rpFeedbackEngine.ts`.
- **Invariantes:** Nunca renombrar prefijos locales (`il_*`, `ironlog_*`, `mevra_*`, `repyntra_*`); nunca romper `GainsLabBackupV1` ni `firestore.rules` (en `users/{uid}`, `exerciseSfrHistory` vive dentro de `config`; `Log.sessionFeedback` es local-only); i18n solo con `pickLang(lang, { es, en })`.
- **Auditorías UI:** Para cambios visuales o de placing usar **`impeccable-visual-audit`** (`impeccable`) o **`unslop-visual-audit`** (`unslop`) respetando siempre el gate `@2x` ANTES/DESPUÉS antes de tocar código.

## 4. Comandos esenciales (Windows PowerShell)
```powershell
Set-Location C:\Dev\IronLog-React
npm run verify            # check-no-secrets + lint + build:strict + vitest + validate-kong + bundle:report
npm run build-android     # validate-android-env + build + npx cap sync android
```
- **Compilar APK release en esta máquina (Gradle 8.14):**
  1. Calentar script cache con JDK 17: `$env:JAVA_HOME = "C:\Users\Gabriel\.gradle\jdks\eclipse_adoptium-17-amd64-windows.2"; .\gradlew.bat help --no-daemon`
  2. Compilar APK con Android Studio JBR: `$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"; $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"; .\gradlew.bat assembleRelease`

---

## 5. Prompt listo para iniciar el nuevo chat
Copia y pega esto en tu nueva conversación:

> Lee `HANDOFF.md`, `docs/MEVRA_MASTER.md` y `AGENTS.md` en `C:\Dev\IronLog-React` para retomar el contexto completo de MEVRA (`v4.11.1`, rama `feat/repyntra-rp-restructure`). Confirma brevemente el estado actual y dime en qué seguimos.
