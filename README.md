# MEVRA (IronLog-React)

Tracker de entrenamiento de hipertrofia y fuerza **local-first**, gratuito y sin paywalls, inspirado en la metodología **RP Periodization / RP Hypertrophy App**, construido con React, TypeScript estricto, Tailwind CSS, Zustand, Firebase (V2 sync) y Capacitor 8 (Android).

- **Documentación maestra y dirección visual:** [`docs/MEVRA_MASTER.md`](docs/MEVRA_MASTER.md)
- **Handoff para retomar sesión:** [`HANDOFF.md`](HANDOFF.md)
- **Estándar de ingeniería:** [`AGENTS.md`](AGENTS.md)
- **Pasos manuales de Firebase (propietario):** [`docs/FIREBASE_MANUAL_STEPS.md`](docs/FIREBASE_MANUAL_STEPS.md)

## Requisitos y Scripts

- **Node.js** + dependencias (`npm install`)
- Variables locales de Firebase en `.env.local` (no versionadas)

```bash
npm run dev            # Servidor de desarrollo Vite
npm run verify         # Secret check + ESLint + tsc/Vite strict + Vitest + KONG + Bundle Report
npm run build-android  # Validación entorno Android + build web + npx cap sync android
```
