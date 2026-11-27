# CampusSphere — Pentecost University Academic Repository

An offline-first, AI-powered mobile academic repository for **Pentecost University (PU), Ghana**, built with **Expo (React Native + TypeScript + Expo Router)**, **Firebase** (Auth, Firestore, Storage, Cloud Functions, Security Rules), and **Gemini API** (server-side only).

---

## Core Architecture

- **Strict Role Separation (`student` | `lecturer` | `admin`)**: Stored in Firebase Auth custom claims + `users/{uid}` and enforced by [firestore.rules](firestore.rules) and [storage.rules](storage.rules).
- **3-Tap Access & Offline-First Engine** ([src/services/offlineService.ts](src/services/offlineService.ts)):
  - Search courses directly from Home or Library, open `"Continue studying"`, or jump straight to the student's registered programme & level.
  - Resumable downloads via `expo-file-system` + cached structure metadata in `AsyncStorage`, viewable in airplane mode.
- **The Vault**: Verified past exam questions & marking guides organized by year and semester.
- **3-Step Guided Upload & Duplicate Prevention** ([app/(lecturer)/upload.tsx](app/(lecturer)/upload.tsx), [functions/src/materials.ts](functions/src/materials.ts), [functions/src/structure.ts](functions/src/structure.ts)):
  - Zero duplicate course codes per programme (`programmeId + normalizedCode`).
  - SHA-256 hash + title/type duplicate checks for material uploads.
- **Sphere AI** ([functions/src/sphereAi.ts](functions/src/sphereAi.ts)):
  - Extracts page/slide chunks (`pdf-parse` for PDF, `jszip` for PPTX/DOCX) into `aiIndex/{materialId}`.
  - Answers Q&A, generates summaries, and builds 5-question multiple-choice quizzes strictly from published course materials with page citations (or replies `"I couldn't find that in your course materials."`).
- **Ghana Data Protection Act (Act 843)**: Consent capture & server timestamp at sign-up, consent viewer & data deletion request in Profile.

---

## Setup & Running Locally

### 1. Environment Variables
1. Copy `.env.example` to `.env` and fill in your Firebase Web SDK client keys:
   ```bash
   cp .env.example .env
   ```
2. Copy `functions/.env.example` to `functions/.env` and set your server-side Gemini key:
   ```bash
   cp functions/.env.example functions/.env
   ```

### 2. Install & Build
```bash
npm install
npm --prefix functions install
npm --prefix functions run build
```

### 3. Run on Expo Go (SDK 58) Without Terminal QR Scanning
The app is linked to Expo project `@heaven_bound/campussphere` (`d60c1ccb-babd-415f-8963-761a6ba3efd7`) and published via EAS Update (`preview` branch).
- Open **Expo Go (SDK 58)** on your phone signed in as `heaven_bound` and launch **CampusSphere** directly from your projects list (no laptop or terminal QR needed).
- To publish a new update to Expo:
  ```bash
  npx eas-cli update --branch preview --environment preview --message "Describe update"
  ```
- To run locally instead:
  ```bash
  npx expo start
  ```

### 4. Hosting Web Build on Vercel
[vercel.json](vercel.json) is preconfigured for Expo Router single-page web export (`dist/`):
```bash
npm run build:web
npx vercel --prod
```

### 5. Firebase Emulators & Security Rules Tests
Requires Java (JDK 17+) and `firebase-tools`:
```bash
npm run typecheck
npm run test:unit
npm run test:rules
```

### 6. Provisioning Admin & Optional Demo Seed Data
- **Production Admin Creation** (no self-registration exists for Admins):
  ```bash
  cd scripts/seed
  npm install
  ADMIN_EMAIL=admin@pentecost.edu.gh ADMIN_PASSWORD=ChangeMe123! ADMIN_NAME="PU Admin" npm run create-admin
  ```
- **Optional Demo Seed** (2 faculties, 5 courses, 2022–2024 past questions, sample users with `0` initial downloads):
  ```bash
  cd scripts/seed
  npm run seed
  ```
