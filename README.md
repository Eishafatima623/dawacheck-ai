# DawaCheck — AI-Powered Medicine Strip Verification & Family Health Cabinet

**Author:** Eisha Fatima (SAP ID: `70177780`)  
**Repository:** [https://github.com/Eishafatima623/dawacheck-ai](https://github.com/Eishafatima623/dawacheck-ai)  
**Live Demo:** [https://dawacheck-ai.vercel.app](https://dawacheck-ai.vercel.app)

> **One-Line Pitch:** Photograph any medicine strip or blister pack to instantly verify active ingredients, check expiry status, inspect packaging cues, read guidance in English & Urdu, and organize your household's Family Medicine Cabinet.

---

## Problem Statement

In many households, medicine strips are separated from their outer cartons, leaving families and elderly parents squinting at tiny batch codes, worn-out expiry dates, and unfamiliar brand names. People frequently struggle to verify:
1. Whether a leftover tablet strip is still safe, expiring soon, or already expired.
2. What the active generic salt and common purpose of a brand-name medicine are.
3. Whether print alignment, foil embossing, or stamping looks consistent or needs extra pharmacist verification.
4. Which medicines are already stored at home across parents, children, and first-aid kits.

DawaCheck solves this with a structured multimodal Gemini Vision pipeline paired with persistent MongoDB storage and a bilingual English/Urdu family workspace.

---

## Key Features

- **Gemini 3.8 Flash Vision OCR & Gatekeeper:** Rejects non-medicine photos cleanly without hallucinating, then extracts brand name, generic salt, manufacturer, batch number, and printed expiry date.
- **Bilingual English + Urdu (اردو) Guidance:** Generates plain-language common uses, general dosage references, and safety warnings in both English and natural RTL Urdu script, with a side-by-side comparison toggle.
- **Expiry & Authenticity Screening:** Classifies expiry against today's date (`safe`, `expiring_soon` within 60 days, `expired`, `unreadable`) and highlights packaging print/stamp cues (`looks_authentic`, `suspicious`, `unverified`) with a confidence meter.
- **Personal Scan History:** Searchable and filterable verification archive (`/history`) with compressed thumbnail previews, expandable bilingual detail modals, and ownership-verified deletion.
- **Family Medicine Cabinet:** Full CRUD workspace (`/cabinet`) to save scanned strips or add medicines manually, organize by family member (`Self`, `Parents`, `Children`, `Other`), sort by expiry urgency, edit schedules/notes, and monitor expiry alerts.
- **Secure Auth & User Settings:** Registration, login, logout, and profile/language/password management (`/settings`) using Zod validation, `bcryptjs` (cost factor 10), and signed `httpOnly` JWT session cookies (`jose`).

---

## Full-Stack Architecture & Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, JavaScript, Turbopack) |
| **Styling & Icons** | Tailwind CSS v4, `lucide-react` |
| **Database & ODM** | MongoDB Atlas + Mongoose (serverless cached connection in `lib/db.js`) |
| **Authentication** | `jose` (HS256 signed JWT in `httpOnly` cookies) + `bcryptjs` (cost 10) |
| **Validation** | `zod` request & Gemini JSON output validation |
| **AI Vision Engine** | Google Gemini Vision REST API (`gemini-3.8-flash`) |

### Request Flow

```text
Browser (Compressed Canvas JPEG + Preview)
   │
   ▼  HTTPS + httpOnly JWT Cookie (guarded by proxy.js + getServerSession)
Next.js Route Handlers (/app/api/*)
   ├── /api/auth/*      ──► Zod + bcryptjs + jose cookie + User collection
   ├── /api/scan        ──► Gemini Vision REST API ──► Zod validation ──► Scan collection
   ├── /api/scans/*     ──► Search / Filter / Delete user-owned Scan records
   ├── /api/dashboard   ──► Aggregated user metrics & latest 5 scans
   ├── /api/cabinet/*   ──► Family Medicine Cabinet CRUD (CabinetItem collection)
   └── /api/settings    ──► Profile, preferredLanguage (en/ur), & password update
```

---

## Folder Structure

```text
dawacheck-ai/
├── app/
│   ├── (auth)/
│   │   ├── login/page.jsx         # Login UI
│   │   └── register/page.jsx      # Registration UI
│   ├── api/
│   │   ├── auth/                  # register, login, logout route handlers
│   │   ├── cabinet/               # GET, POST, PATCH [id], DELETE [id]
│   │   ├── dashboard/             # Live user metrics & recent scans
│   │   ├── scan/                  # Gemini Vision analyzer + persistence
│   │   ├── scans/                 # History search/filter & DELETE [id]
│   │   └── settings/              # Profile, language, & password API
│   ├── cabinet/page.jsx           # Family Medicine Cabinet UI
│   ├── dashboard/page.jsx         # Live Dashboard UI
│   ├── history/page.jsx           # Scan History UI
│   ├── scan/page.jsx              # AI Medicine Strip Scanner UI
│   ├── settings/page.jsx          # User Settings UI
│   ├── globals.css
│   ├── layout.js
│   └── page.jsx                   # Responsive Landing Page
├── components/                    # AppShell, Navbar, AuthForm, Workspaces, Result Card
├── docs/
│   ├── design.md                  # User stories, architecture, schema & API spec
│   └── proposal.md                # Semester project proposal & Idea Quality Test
├── lib/
│   ├── auth.js                    # jose JWT signing/verification & session helpers
│   ├── db.js                      # Global cached Mongoose connection
│   ├── gemini.js                  # Gemini Vision REST integration & Zod validator
│   ├── scanFormatters.js          # Shared status badges & date helpers
│   └── validators.js              # Zod schemas for auth, scan, cabinet, settings
├── models/
│   ├── CabinetItem.js             # Family Medicine Cabinet schema
│   ├── Scan.js                    # AI Medicine Scan schema
│   └── User.js                    # User account & preference schema
├── proxy.js                       # Route protection redirecting unauthenticated traffic
├── .env.example                   # Environment template
└── package.json
```

---

## Database Schema Overview

- **`User` (`models/User.js`):** `name`, unique lowercase `email`, `passwordHash`, `preferredLanguage` (`"en"` | `"ur"`), `createdAt`.
- **`Scan` (`models/Scan.js`):** `userId` (indexed ref `User`), `medicineName`, `genericFormula`, `manufacturer`, `batchNumber`, `expiryDate`, `expiryStatus`, `authenticityStatus`, `authenticityNotes`, `usesEnglish`, `usesUrdu`, `dosageGuidanceEnglish`, `dosageGuidanceUrdu`, `warningsEnglish`, `warningsUrdu`, `confidenceScore`, `imagePreview`, `createdAt`.
- **`CabinetItem` (`models/CabinetItem.js`):** `userId` (indexed ref `User`), `medicineName`, `genericFormula`, `expiryDate`, `expiryStatus`, `dosageSchedule`, `familyMember`, `notes`, optional `sourceScanId` (ref `Scan`), `createdAt`.

---

## Local Setup & Environment Variables

### 1. Clone & Install
```bash
git clone https://github.com/Eishafatima623/dawacheck-ai.git
cd dawacheck-ai
npm install
```

### 2. Configure `.env.local`
Copy `.env.example` to `.env.local` and supply your credentials:

| Variable | Required | Description | Example |
| :--- | :---: | :--- | :--- |
| `MONGODB_URI` | Yes | MongoDB Atlas connection URI | `mongodb+srv://user:pass@cluster.mongodb.net/dawacheck` |
| `JWT_SECRET` | Yes | Secret key (32+ chars) for signing JWT session cookies | `your_32_char_random_secret_key` |
| `GEMINI_API_KEY` | Yes | Google Gemini API key for Vision strip analysis | `AIza...` |
| `AI_MODEL` | No | Gemini Vision model ID (defaults to `gemini-3.8-flash`) | `gemini-3.8-flash` |

### 3. Run Locally or Build
```bash
npm run dev     # Start development server at http://localhost:3000
npm run lint    # Run ESLint checks
npm run build   # Build optimized production bundle
```

---

## Medical Disclaimer

> **For informational and educational reference only; does not replace licensed medical advice.**  
> DawaCheck uses AI vision to read packaging text and summarize general reference information. Always verify physical expiry stamps directly and consult a qualified doctor or licensed pharmacist before taking, stopping, or changing any medication.
