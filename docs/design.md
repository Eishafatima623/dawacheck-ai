# System Design Document — DawaCheck

**Project Title:** DawaCheck — AI-Powered Medicine Strip Verification & Family Health Cabinet  
**Author:** Eisha Fatima (SAP ID: 70177780)  
**Repository:** https://github.com/Eishafatima623/dawacheck-ai  

---

## 1. User Stories & Acceptance Criteria

### US-1: Account Registration & Authentication
- **As a** new user, **I want to** register with my name, email, and password **so that** my scans and family medicine cabinet remain private.
- **Acceptance Criteria:**
  - Registration validates `name` (min 2 chars), valid `email`, and `password` (min 8 chars) using Zod.
  - Duplicate email addresses return HTTP `409 Conflict` with a clear message.
  - Passwords are hashed with `bcryptjs` (cost factor `10`) before saving to MongoDB; plaintext passwords are never stored or returned.
  - Successful registration or login issues an `httpOnly`, `SameSite=Lax` signed JWT session cookie (`jose` HS256).

### US-2: Protected Workspace Navigation
- **As an** unauthenticated visitor, **I want** private pages to stay protected **so that** nobody can view another household's medical cabinet.
- **Acceptance Criteria:**
  - Visiting `/dashboard`, `/scan`, `/history`, `/cabinet`, or `/settings` without a valid session cookie redirects to `/login`.
  - Logging out via `/api/auth/logout` clears the session cookie and revokes access to protected routes.

### US-3: Medicine Strip Photo Scan & Verification
- **As a** caregiver, **I want to** upload or capture a photo of a medicine strip **so that** I can quickly verify its name, generic salt, expiry date, and packaging clues.
- **Acceptance Criteria:**
  - Accepted image uploads are validated for type and size before invoking `gemini-2.5-flash`.
  - AI output is normalized into structured JSON (brand name, generic name, strength, batch number, expiry date, expiry status, packaging notes, summary, disclaimer).
  - Every result displays: *"For informational reference only; not medical advice."*

### US-4: Scan History Review
- **As a** user, **I want to** view a chronological log of my past scans **so that** I can revisit previous verifications.
- **Acceptance Criteria:**
  - `/history` lists only scans belonging to the authenticated `userId`, ordered newest first.
  - Users can inspect scan details or delete old scan entries.

### US-5: Family Health Cabinet Management
- **As a** household manager, **I want to** save verified medicines into a Family Health Cabinet **so that** I can track quantities, assign family members, and spot expiring items early.
- **Acceptance Criteria:**
  - Users can add, edit, and remove cabinet entries scoped to their `userId`.
  - Items display computed expiry status (`valid`, `expiring_soon`, `expired`, `unknown`) based on `expiryDate`.

### US-6: User Preferences
- **As a** user, **I want to** choose my preferred summary language (`en` or `ur`) **so that** medicine explanations are easy for my family to understand.
- **Acceptance Criteria:**
  - `preferredLanguage` defaults to `"en"` on user creation and can be updated in `/settings`.

---

## 2. System Architecture Flow

```text
+-------------------------------------------------------------------------+
|                        Client Browser (Next.js App)                     |
|  - Landing Page (/), Auth UI (/login, /register)                        |
|  - Protected Pages (/dashboard, /scan, /history, /cabinet, /settings)   |
+------------------------------------+------------------------------------+
                                     | HTTPS + httpOnly JWT Cookie
                                     v
+-------------------------------------------------------------------------+
|                  Next.js App Router Edge/Proxy Layer                    |
|  - proxy.js / server auth guard verifies JWT via `jose`                 |
|  - Redirects unauthenticated visitors from protected routes to /login   |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                    Next.js Route Handlers (/app/api/*)                  |
|  - Zod request validation & error normalization                         |
|  - Auth APIs: /api/auth/register, /api/auth/login, /api/auth/logout     |
|  - Domain APIs: /api/scans, /api/cabinet, /api/settings                 |
+------------------+----------------------------------+-------------------+
                   |                                  |
                   v                                  v
+----------------------------------+   +----------------------------------+
|    MongoDB Atlas via Mongoose    |   |   Google Gemini Vision API       |
|  - Global cached connection      |   |  - Model: gemini-2.5-flash       |
|    (`lib/db.js` for serverless)  |   |  - Structured strip OCR &        |
|  - Collections:                  |   |    packaging anomaly analysis    |
|    * users                       |   +----------------------------------+
|    * scans                       |
|    * cabinetitems                |
+----------------------------------+
```

---

## 3. MongoDB Database Schema

### 3.1 `User` (`models/User.js`)
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key (auto-generated) |
| `name` | `String` | Required, trimmed, 2–80 chars |
| `email` | `String` | Required, unique, lowercase, trimmed, indexed |
| `passwordHash` | `String` | Required, `bcryptjs` hash (cost factor 10) |
| `preferredLanguage` | `String` | Enum `["en", "ur"]`, default `"en"` |
| `createdAt` | `Date` | Auto-generated timestamp (`default: Date.now`) |

### 3.2 `Scan` (`models/Scan.js`)
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `userId` | `ObjectId` | Required, ref `User`, indexed |
| `medicineName` | `String` | Extracted brand/product name |
| `genericName` | `String` | Active pharmaceutical ingredient(s) |
| `strength` | `String` | Dosage strength (e.g., `500 mg`) |
| `batchNumber` | `String` | Printed batch / lot number |
| `expiryDate` | `String` | Normalized `YYYY-MM` or `YYYY-MM-DD` / raw text |
| `expiryStatus` | `String` | Enum `["valid", "expiring_soon", "expired", "unknown"]` |
| `packagingStatus` | `String` | Enum `["looks_consistent", "needs_review", "unclear"]` |
| `summary` | `String` | Plain-language informational summary |
| `warnings` | `[String]` | Array of packaging or readability observations |
| `modelUsed` | `String` | AI model identifier (e.g., `gemini-2.5-flash`) |
| `createdAt` | `Date` | Indexed scan timestamp |

### 3.3 `CabinetItem` (`models/CabinetItem.js`)
| Field | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary key |
| `userId` | `ObjectId` | Required, ref `User`, indexed |
| `scanId` | `ObjectId` | Optional ref `Scan` |
| `medicineName` | `String` | Required, trimmed |
| `genericName` | `String` | Optional active ingredient |
| `quantity` | `String` | e.g., `"1 strip (10 tablets)"` |
| `assignedTo` | `String` | Family member label (e.g., `"Parents"`, `"General"`) |
| `expiryDate` | `Date` | Optional parsed expiry date for alerts |
| `notes` | `String` | Storage/usage reminder notes |
| `createdAt` | `Date` | Auto-generated |
| `updatedAt` | `Date` | Auto-updated on edit |

---

## 4. REST API Endpoints Table

| Method | Endpoint | Auth Required | Purpose |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | No | Validate input with Zod, hash password (`bcryptjs`), create `User`, set JWT `httpOnly` cookie |
| `POST` | `/api/auth/login` | No | Verify credentials against `User.passwordHash`, issue signed JWT `httpOnly` cookie |
| `POST` | `/api/auth/logout` | No | Clear the session cookie and return `200 OK` |
| `GET` | `/api/auth/me` | Yes | Return current authenticated user profile (`id`, `name`, `email`, `preferredLanguage`) |
| `POST` | `/api/scans` | Yes | Upload medicine strip photo, invoke `gemini-2.5-flash`, store & return structured `Scan` |
| `GET` | `/api/scans` | Yes | List authenticated user's scan history |
| `DELETE` | `/api/scans/[id]` | Yes | Delete a specific scan owned by the user |
| `GET` | `/api/cabinet` | Yes | List user's Family Health Cabinet items with expiry flags |
| `POST` | `/api/cabinet` | Yes | Add a new medicine to the Family Health Cabinet |
| `PATCH` | `/api/cabinet/[id]` | Yes | Update cabinet item quantity, notes, or assigned member |
| `DELETE` | `/api/cabinet/[id]` | Yes | Remove a cabinet item |
| `PATCH` | `/api/settings` | Yes | Update user profile / `preferredLanguage` |
