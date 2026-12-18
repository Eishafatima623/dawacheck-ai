# DawaCheck AI — Clinical Medicine Verification & Family Safety Platform

**Author:** Eisha Fatima (SAP ID: `70177780`)  
**Repository:** [https://github.com/Eishafatima623/dawacheck-ai](https://github.com/Eishafatima623/dawacheck-ai)  
**Live Demo:** [https://dawacheck-ai.vercel.app](https://dawacheck-ai.vercel.app)

> **One-Line Pitch:** Photograph any medicine strip or box to verify brand names, active salts, and expiry status with English & RTL Urdu guidance, check symptoms & food-drug interactions, compare Pakistani generics, schedule reminders, and inspect pharmacy availability.

---

## Problem Statement

In many households, blister strips are separated from outer cartons, leaving families and elderly parents struggling to read faded batch numbers, expiry dates, and unfamiliar medicine names—or determine safe drug combinations and affordable generic equivalents. DawaCheck AI provides an accessible, resilient, bilingual clinical toolkit tailored for families in Pakistan.

---

## Key Features & Clinical Modules

1. **Dual-Side Strip & Box Scanner (`/scan` -> `Scan Medicine`):**
   - Client-side `<canvas>` resizing (`1600px` max side) + contrast/sharpen preprocessing and quick medicine-name lookup.
   - Multimodal Gemini 2.5 Flash Vision (`x-goog-api-key` header) -> `gemini-2.5-flash-lite` -> `gemini-3.8-flash` -> Groq Vision (`meta-llama/llama-4-scout-17b-16e-instruct`), plus `tesseract.js` OCR and a 62-medicine Pakistani fallback DB (`lib/medicineCatalog.js`).
   - **Bento Result Card:** Shows Daily Pill Compartment Schedule (`Morning`, `Afternoon`, `Night`), radial confidence gauge, inline **Edit / Confirm Name** when clarity is low, **1-Tap Set Reminder**, **Share on WhatsApp**, **Print Safety Slip**, `SpeakGuidanceButton`, and **Save to Family Cabinet**.

2. **AI Symptom & OTC Guidance Checker (`SymptomChecker.jsx` + `POST /api/symptoms`):**
   - Accepts English, Roman Urdu (`"bukhar aur sar dard"`, `"acidity after meal"`), or Urdu symptoms plus quick chips (`Fever`, `Headache`, `Cold / Flu`, `Acidity`, `Cough`, `Body Pain`, `Nausea`).
   - Returns bilingual possible causes, safe Pakistani OTC reference options, **Food & Drug Interaction hints**, home care steps, urgent red flags, and TTS playback (`SpeakGuidanceButton`).

2. **Medicine Reminders (`MedicineReminder.jsx`):**
   - Persists schedules in `localStorage` (`"dawacheck_reminders"`) with create, active/paused toggle, **Mark Taken Today**, and delete controls.
   - Supports dosage, time slot (`Morning / صبح`, `Afternoon / دوپہر`, `Night / رات`), meal timing (`Before Meal / کھانے سے پہلے`, `After Meal / کھانے کے بعد`), custom `HH:MM` time, browser `Notification` alerts, in-app due-dose banner, and Web Audio chime.

3. **Multi-Medicine Drug Interaction Checker (`InteractionChecker.jsx` + `POST /api/interactions`):**
   - Screens 2 to 4 medicines simultaneously (including 1-tap Pakistani sample pairs like `Risek + Clopidogrel`, `Panadol + Ponstan`, `Brufen + Augmentin`, `Diabetrol + Panadol`).
   - Returns overall severity (`Safe`, `Moderate Caution`, `High Risk / Avoid`), duplicate-salt warnings, and pair-by-pair explanations in **English** & **Urdu (`dir="rtl"`)**.

4. **Pakistani Generic Medicine Finder (`GenericFinder.jsx` + `POST /api/generics`):**
   - Search by Pakistani brand (`Augmentin 625mg`, `Risek 40mg`, `Panadol`, `Diabetrol`, `Brufen`, `Flagyl`, `Rigix`, `Lipitor`) or generic salt (`Amoxicillin + Clavulanic Acid`, `Omeprazole`, `Paracetamol`, `Metformin`).
   - Returns reference brand details, 3–4 Pakistani DRAP-equivalent alternatives with estimated PKR pack prices, therapeutic class, and bilingual bioequivalence guidance.

5. **Medicine Availability Finder (`MedicineAvailability.jsx`):**
   - City-scoped lookup (`Lahore`, `Okara`, `Islamabad`, `Karachi`, `Rawalpindi`, `Faisalabad`) showing stock status (`In Stock`, `Limited Stock`, `Prescription Required`), PKR retail price estimates, storage/cold-chain instructions (`2°C–8°C`), 1-tap search links for **Dvago**, **Dawaai.pk**, and **Servaid**, plus **Find Pharmacies Near Me** Google Maps search.

6. **Obsidian-Teal Clinical Bento UI, Dark/Light Mode & Instant `English | اردو` RTL Toggle:**
   - Top Obsidian-Teal header (`#062825`) with persistent `English | اردو` (`"dawacheck_lang"`) and Dark/Light theme (`"dawacheck_theme"`) toggles, switching every tab and result card immediately on the client without re-running API calls.

7. **Family Health Cabinet, History & Secure Auth (`/dashboard`, `/cabinet`, `/cabinet/print`, `/history`, `/settings`):**
   - MongoDB + Mongoose storage with SHA-256 duplicate scan caching, expiry/low-stock alerts, printable Doctor Visit Summary, and `jose` HS256 `httpOnly` cookie authentication (`bcryptjs`).

---

## Full-Stack Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16.5.1 (App Router, React 19, JavaScript, Turbopack) |
| **Styling & Icons** | Tailwind CSS v4 (`dark` class variant + RTL support), `lucide-react` |
| **Client OCR** | `tesseract.js` browser worker (`6000ms` timeout fallback) |
| **Database & ODM** | MongoDB Atlas + Mongoose (`lib/db.js`) |
| **Authentication** | `jose` (HS256 signed JWT `httpOnly` cookies) + `bcryptjs` |
| **Validation** | `zod` input and AI response schema validation (`lib/validators.js`) |
| **AI & Fallbacks** | Google Gemini REST API (`x-goog-api-key`), Groq API, & Pakistani clinical reference DB |

---

## Folder Structure

```text
dawacheck-ai/
├── app/
│   ├── (auth)/login & register    # Authentication pages
│   ├── api/
│   │   ├── auth/                  # register, login, logout handlers
│   │   ├── cabinet/               # CRUD + cabinet duplicate/interaction endpoint
│   │   ├── dashboard/             # Dashboard metrics & recent scans
│   │   ├── generics/              # POST generic brand equivalence finder
│   │   ├── interactions/          # POST 2-4 medicine clinical interaction checker
│   │   ├── scan/                  # Multimodal Vision + OCR strip analyzer
│   │   ├── scans/                 # Archive filter/delete handlers
│   │   ├── settings/              # Profile, language & password update
│   │   └── symptoms/              # POST bilingual symptom & OTC guidance checker
│   ├── cabinet/                   # Family Medicine Cabinet & /cabinet/print
│   ├── dashboard/                 # Family Safety Dashboard
│   ├── history/                   # Scan Archive UI
│   ├── scan/                      # 5-Tab Clinical Medicine Safety Hub
│   └── settings/                  # User Account Settings
├── components/                    # Navbar, AppShell, ScanWorkspace, 4 Clinical Modules, Result Cards
├── lib/
│   ├── availability.js            # Pakistani cities, storage & pharmacy search helpers
│   ├── gemini.js                  # Fast Gemini/Groq/OCR cascade & interaction/generic AI
│   ├── medicineFallback.js        # Pakistani medicine DB, generic DB, & interaction rules
│   ├── preferences.js             # localStorage hooks for language, theme & reminders
│   └── validators.js              # Zod request schemas
└── models/                        # User, Scan, CabinetItem Mongoose schemas
```

---

## Local Setup & Environment Variables

### 1. Clone & Install
```bash
git clone https://github.com/Eishafatima623/dawacheck-ai.git
cd dawacheck-ai
npm install
```

### 2. Configure `.env.local` (Names Only — Never Commit Secrets)
Copy `.env.example` to `.env.local` and provide your own values:

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `JWT_SECRET` | Yes | Secret key (32+ chars) for signing `dawacheck_session` cookies |
| `GEMINI_API_KEY` | Yes | Google Gemini API key sent via `x-goog-api-key` header |
| `GROQ_API_KEY` | Recommended | Secondary Groq API key for fast vision/OCR text fallback |

### 3. Run & Verify Locally
```bash
npm run dev
npm run lint
npx tsc --noEmit -p jsconfig.json
npm run build
```

---

## Medical Disclaimer

> **For informational reference only; not medical advice.**  
> DawaCheck AI assists families with packaging reading, reminders, generic comparison, and interaction awareness. Always verify physical expiry stamps directly on the blister strip and consult a licensed doctor or pharmacist before starting, changing, or combining any medication.
