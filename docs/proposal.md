# Project Proposal — DawaCheck

**Project Title:** DawaCheck — AI-Powered Medicine Strip Verification & Family Health Cabinet  
**Student Name & SAP ID:** Eisha Fatima (70177780)  
**Repository:** https://github.com/Eishafatima623/dawacheck-ai  

---

## 1. One-Line Pitch
DawaCheck helps families photograph any medicine strip or blister pack to instantly read active ingredients, check expiry dates, flag packaging quality anomalies, and track household medications in one organized Family Health Cabinet.

---

## 2. Problem Statement
In South Asian households and busy family homes, medicine strips are routinely separated from outer cardboard cartons, leaving elderly parents and caregivers squinting at faded batch codes, tiny expiry stamps, and unfamiliar brand names. People frequently struggle to know:
1. Whether a leftover tablet strip is still within its expiry date or already expired.
2. What the active generic ingredient and common purpose of a brand-name medicine are, especially when a relative brings home a strip from a local pharmacy.
3. Whether packaging print quality, spelling, or batch formatting shows signs of tampering or potential counterfeiting before taking a dose.
4. Which medicines are already sitting in the home drawer so families avoid duplicate purchases or accidental use of expired stock.

Existing general-purpose AI chatbots lack structured medical-packaging verification workflows, persistent household medicine tracking, and expiry alerts tailored for everyday families.

---

## 3. Target User Persona
**Primary Persona — Caregiving Household Manager ("Amina, 34"):**
- **Context:** Manages medications for aging parents (blood pressure, diabetes, pain relief) and young children in a multi-generational household.
- **Pain Points:** Keeps dozens of partial blister strips in a kitchen drawer or bedroom box; cannot easily read worn-out `EXP` dates on foil backs; worries about counterfeit strips from neighborhood pharmacies; often forgets which medicines have expired.
- **Goals:** Snap a quick photo on her phone, get a clear English/Urdu-friendly summary of what the medicine is, confirm its expiry status, and save it to a shared Family Health Cabinet with proactive expiry reminders.
- **Tech Comfort:** Uses WhatsApp and smartphone cameras daily; expects a clean, mobile-first web app with zero clutter and instant clarity.

---

## 4. Three Existing Alternatives & Gap Analysis

| Alternative | What It Does | Gap Compared to DawaCheck |
| :--- | :--- | :--- |
| **1. General AI Chatbots (ChatGPT / Gemini Web)** | Accepts ad-hoc photo uploads and answers free-form prompts. | No structured extraction schema (brand, generic, batch, expiry), no confidence/disclaimer guardrails, no scan history, and no Family Health Cabinet with expiry tracking. |
| **2. Pharmacy / Drug Reference Apps (e.g., Drugs.com, Medscape, 1mg)** | Provides clinical monographs and text-based drug search. | Built primarily for clinicians or text lookups rather than photographing worn blister foils; does not track personal household inventory or flag packaging quality anomalies. |
| **3. Manual Spreadsheets / Pill Reminder Apps (e.g., Medisafe)** | Tracks daily dose schedules when users manually type medicine names. | Requires tedious manual typing of hard-to-read strip labels, does not extract batch/expiry dates from packaging photos, and offers no visual strip verification. |

---

## 5. Seven-Step User Flow
1. **Discover & Sign Up:** User visits the DawaCheck landing page, reviews the informational-use disclaimer, and creates a free account (or logs in) via `/register` or `/login`.
2. **Access Dashboard:** Authenticated user lands on `/dashboard`, viewing recent verification checks, expiring cabinet alerts, and quick actions.
3. **Capture or Upload Strip:** User navigates to `/scan` and captures/uploads a clear photo of the front or foil back of a medicine strip or box.
4. **AI Extraction & Verification:** DawaCheck sends the image to the Gemini Vision pipeline (`AI_MODEL=gemini-2.5-flash`), extracting brand name, generic salt, strength, batch number, manufacturing/expiry dates, and visual packaging notes.
5. **Review Structured Result:** User sees a structured verification card showing expiry status (Valid / Expiring Soon / Expired / Unclear), packaging check indicators, plain-language usage summary, and an explicit non-medical-advice safety disclaimer.
6. **Save to Family Health Cabinet:** With one click, the user saves the verified medicine into `/cabinet` (assigning a family member tag, quantity/notes, and expiry reminder threshold).
7. **Monitor & Audit History:** Over time, the user reviews past scans in `/history`, updates or removes finished strips in `/cabinet`, and adjusts language or alert preferences in `/settings`.

---

## 6. MoSCoW Feature List

### Must Have (Core MVP)
- Secure user registration, login, logout, and JWT `httpOnly` cookie session management (`bcryptjs` + `jose` + MongoDB).
- Protected application routes (`/dashboard`, `/scan`, `/history`, `/cabinet`, `/settings`) with automatic redirect to `/login`.
- Responsive medical-tech Landing Page (`/`) explaining DawaCheck in under 10 seconds with a clear *"For informational reference only; not medical advice"* disclaimer.
- AI-powered medicine strip photo analysis (`gemini-2.5-flash`) returning structured medicine identity, expiry assessment, and packaging quality flags.
- Personal Scan History (`/history`) and Family Health Cabinet CRUD (`/cabinet`).

### Should Have
- Dual-Side Strip Verification (printed label + optional front blister/tablet photo) and Doctor's Prescription Reader (`نسخہ / Prescription`) extracting bilingual schedules.
- Family Cabinet Drug-to-Drug Interaction & Duplicate Salt Checker (instant local duplicate-salt warnings + AI interaction screening).
- Bilingual Voice Read-Aloud (`Listen (English)` / `اردو میں سنیں`) using browser `window.speechSynthesis`.
- Automatic Expiry (Expired / Expiring Within 30 Days) & Low-Stock Alerts on `/dashboard` and `/cabinet`.
- One-Click Printable Doctor Visit Summary (`/cabinet/print`) respecting active family member filters.
- Language preference (`en` / `ur`) stored in user settings (`/settings`) and search/filter controls in Scan History and Family Cabinet.

### Could Have
- Family member profile labels inside the cabinet (e.g., Parents, Kids, First Aid Kit).
- Exportable cabinet summary or printable household inventory sheet.
- Confidence score breakdown for blurry or partially torn foil prints.

### Won't Have (Out of Scope for Current Semester Release)
- Clinical diagnosis, prescription generation, or personalized dosage recommendations.
- Direct e-pharmacy ordering, payment processing, or insurance billing.
- Regulatory barcode/GS1 serialization integration with manufacturer ERP databases.

---

## 7. Idea Quality Test (Scored 15 / 16)

| Criterion | Question | Score (0–2) | Justification |
| :--- | :--- | :---: | :--- |
| **1. Real Pain Point** | Does it solve a frequent, recognizable problem? | **2 / 2** | Families routinely encounter unlabeled/faded blister strips and expired home medicines. |
| **2. Clear Target User** | Is the primary persona specific and reachable? | **2 / 2** | Caregivers managing household and elderly parents' medicines are a clear, well-defined user group. |
| **3. 10-Second Clarity** | Can a visitor understand the value immediately? | **2 / 2** | "Snap a medicine strip to verify identity, expiry, and track your family cabinet" is instantly clear. |
| **4. AI Differentiation** | Does multimodal AI add genuine value beyond static CRUD? | **2 / 2** | Multimodal vision extracts tiny, curved foil text (batch, EXP, generic salt) that manual forms fail to capture. |
| **5. Technical Feasibility** | Can it be built reliably within a semester stack? | **2 / 2** | Next.js App Router, MongoDB Atlas/Mongoose, `jose` JWT auth, and Gemini 2.5 Flash are proven and cohesive. |
| **6. Daily/Weekly Retention** | Is there a reason to return after one scan? | **2 / 2** | The Family Health Cabinet, scan history, and expiry monitoring encourage ongoing household use. |
| **7. Safety & Scope Control** | Are medical boundaries clearly handled? | **2 / 2** | Explicit informational-only disclaimers and verification framing avoid unsafe diagnostic claims. |
| **8. Market Defensibility** | Is it completely immune to big-tech duplication? | **1 / 2** | General AI assistants can read single photos, so DawaCheck differentiates via structured cabinet memory and expiry alerts. |
| **Total Score** | | **15 / 16** | **Strong Go — High practical utility, clean AI fit, and manageable semester scope.** |
