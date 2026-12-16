# Blood Donor Finder

A full-stack clinical blood donor search, emergency dispatch network, donor eligibility tracker, rare blood group registry, and Pan-India hospital blood bank coordination platform.

---

## Key Features

- **25-Blood-Group Compatibility Engine**
  - Supports all **8 main ABO/Rh types** (`O+`, `O-`, `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`) and **17 rare blood types** including `Rh-null` ("Golden Blood"), `Bombay (Oh)`, `Cis-AB`, `Kell-null (K0)`, `McLeod`, `Jr(a-)`, `Vel-negative`, `Lan-`, `Duffy-null Fy(a-b-)`, `p phenotype`, `Lutheran-null`, `Colton-null`, `Gerbich-negative`, `Er(a-)`, `Diego-negative`, `Dombrock-null`, and `Gwada-negative`.
  - Automatically enforces safe ABO/Rh rules and exact-match-only rules for rare groups, prioritizing compatible available donors.

- **Real-Time Interconnected Emergency SOS & Call Hub**
  - Broadcast critical/urgent patient blood requirements across all **28 States**, **8 Union Territories**, and **780+ districts** of India.
  - Sticky emergency alert banner with Web Audio pager chime notifications, browser Notification API integration, and **1-tap direct phone calling (`tel:`)** & WhatsApp SOS sharing to matched donors and hospital blood banks.
  - Live Emergency Call Room where donors and hospitals submit ETAs, callback numbers, and pledges in real time via Firestore (with full `localStorage` offline/guest fallback).

- **Donation Eligibility Calculator & Auto-Notifications**
  - Calculates next eligible donation dates across Whole Blood (90 days / 120 days), Platelets (14 days), and Double Red Cell (112 days) / Plasma (28 days) intervals.
  - Triggers local in-app and browser notifications automatically on eligibility milestones and includes downloadable `.ics` calendar reminders.

- **Multi-Language Support (8 Indian Languages)**
  - Instant UI, AI chat, Live Voice, and voice-command translation across **English**, **Hindi (`हिन्दी`)**, **Bengali (`বাংলা`)**, **Telugu (`తెలుగు`)**, **Marathi (`मराठी`)**, **Tamil (`தமிழ்`)**, **Gujarati (`ગુજરાતી`)**, and **Kannada (`ಕನ್ನಡ`)**.

- **Hands-Free Voice Commands & AI Clinical Assistant**
  - **Voice Command Bar (`Alt+V`)**: Supports browser Web Speech API and server-side audio transcription (`/api/transcribe`), plus a selectable browser speech confirmation voice.
  - **Gemini AI Chat & Google Search Grounding (`/api/chat`)**: Multi-turn blood compatibility & coordination assistant with fast/general/search modes.
  - **Live Bidirectional Voice Assistant (`/api/live`)**: Real-time WebSocket voice interaction with **8 selectable prebuilt voices** (`Kore`, `Zephyr`, `Aoede`, `Leda`, `Puck`, `Charon`, `Fenrir`, `Orus`).

- **Interactive 3D Blood Cell Lab & India Distribution Analytics**
  - Interactive Three.js 3D blood compatibility & antigen visualizer (`3D Lab` tab).
  - National Indian blood group frequency comparison chart (Patidar & Dhiman, 2021) paired with India 24x7 emergency helplines (`1910`, `104`, `108`, `112`).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Three.js
- **Backend:** Node.js, Express 4, `ws` WebSocket server (`server.ts` serving APIs + Vite/static SPA on port `3000`)
- **AI & Voice:** `@google/genai` SDK (Gemini chat, Google Search grounding, audio transcription, Live API over WebSocket)
- **Database & Auth:** Firebase Authentication (Google Sign-In) + Cloud Firestore with strict `firestore.rules` & local guest-mode `localStorage` fallback
- **Testing:** Node built-in test runner (`tsx --test`) & `@firebase/eslint-plugin-security-rules`

---

## Project Structure

```text
├── server.ts                  # Express HTTP + WebSocket server (/api/chat, /api/transcribe, /api/live)
├── firestore.rules            # Firestore security rules for user & emergency network collections
├── firestore.rules.test.ts    # Automated security rules & Dirty Dozen gate tests
├── firebase-blueprint.json    # Schema definitions for all 8 Firestore collections
├── .env.example               # Environment variable template
├── index.html                 # HTML entry point & metadata
├── package.json               # Scripts and dependencies
└── src/
    ├── App.tsx                # Main application shell, state & Firebase/local sync
    ├── firebase.ts            # Firebase SDK & Firestore initialization
    ├── components/            # UI views, Emergency Hub, Voice Bar, AI Drawer, 3D Lab
    ├── data/                  # Blood groups (25), India locations (28 states + 8 UTs), voices, seeds
    ├── hooks/                 # Voice command hook (Web Speech + audio fallback)
    ├── i18n/                  # 8-language translation dictionary & LanguageContext
    ├── three/                 # Three.js 3D blood lab scene modules
    ├── types/                 # Shared TypeScript interfaces
    └── utils/                 # Compatibility logic, eligibility alerts, Firestore sync, unit tests
```

---

## Prerequisites

- **Node.js** `v20+` (tested on `v22`)
- **npm** (or `bun`)
- A **Gemini API Key** (`GEMINI_API_KEY`) for AI chat, transcription, and Live Voice features
- A **Firebase project** (`firebase-applet-config.json` with Firestore & Google Sign-In enabled) for cross-device cloud sync

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your credentials (never commit `.env`):

```env
GEMINI_API_KEY="your_gemini_api_key"
APP_URL="http://localhost:3000"
# Optional if legacy map features are re-enabled:
VITE_GOOGLE_MAPS_API_KEY=""
```

---

## Getting Started (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server (runs Express + Vite middleware on port `3000`):**
   ```bash
   npm run dev
   ```

3. **Open the app:**
   Navigate to `http://localhost:3000` in your browser.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts `server.ts` with Vite middleware in development on port `3000` |
| `npm run build` | Builds the frontend production bundle into `dist/` |
| `npm run start` | Runs the production Node server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist/` and compiled artifacts |

---

## Testing & Verification

Run all unit tests (blood compatibility, eligibility reminders, India districts, voice command parsing, emergency network matching, translations, and Firestore rules validation):

```bash
npx eslint firestore.rules && npx --yes tsx --test firestore.rules.test.ts src/utils/*.test.ts
```

Run type-checking and production build verification:

```bash
npm run lint && npm run build
```

---

## Backend API Endpoints

- `GET /api/health` — Server health check (`{ status: "ok" }`).
- `POST /api/chat` — Multi-turn Gemini clinical/donor assistant with optional Google Search grounding (`mode: "general" | "fast" | "search"`) and target UI `language`.
- `POST /api/transcribe` — Transcribes short audio voice commands when browser Web Speech API is unavailable.
- `WS /api/live?voice=<voiceName>&lang=<langCode>` — Real-time Gemini Live API audio proxy supporting 8 prebuilt voices and 8 languages.

---

## Security & Firebase Rules

Firestore data access is governed by `firestore.rules` (validated against `firebase-blueprint.json`):
- User-owned collections (`/users/{userId}/donors`, `hospitals`, `requests`, `notifications`, `chatMessages`) are strictly isolated per authenticated user.
- Shared emergency broadcast collections (`/emergencyAlerts`, `/emergencyAlerts/{alertId}/responses`, `/networkProfiles`) require authentication, strict field/type validation, and immutable creator/responder ownership checks, with a default-deny catch-all rule.
- Before deploying publicly, review `firestore.rules` to ensure permissions align with your organization's compliance and privacy requirements.

---

## Medical Disclaimer

This application is an emergency coordination and educational registry tool. **Always verify ABO/Rh blood typing, antibody screening, and cross-matching at a licensed hospital blood bank before any clinical transfusion.**
