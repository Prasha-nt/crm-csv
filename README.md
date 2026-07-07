# GrowEasy AI CSV Importer

An AI-powered CSV importer that intelligently extracts CRM lead information from any CSV format and maps it to GrowEasy CRM fields.

## Features

- **Drag & Drop upload** — or click to browse
- **CSV Preview** — responsive table with sticky headers, horizontal & vertical scrolling
- **AI-powered field mapping** — works with any column names (Facebook exports, Google Ads, Excel sheets, real estate CRMs, etc.)
- **Batch processing** — processes records in batches of 20 with automatic retry on failure
- **Structured results** — shows imported records, skipped records, and success rate
- **Dark mode** — auto-detects system preference

## Tech Stack

| Layer    | Technology                          |
|----------|-------------------------------------|
| Frontend | Next.js 16, TypeScript, Tailwind CSS |
| Backend  | Node.js, Express, TypeScript        |
| AI       | Claude (Anthropic) — `claude-haiku-4-5` |
| Upload   | Multer (10MB limit)                 |
| CSV      | csv-parse                           |

## Project Structure

```
.
├── frontend/          # Next.js app (port 3000)
│   ├── app/
│   │   ├── components/
│   │   │   ├── CSVImporter.tsx   # Main component + state machine
│   │   │   ├── DropZone.tsx      # Drag & drop file upload
│   │   │   ├── DataTable.tsx     # Generic scrollable table
│   │   │   ├── CRMTable.tsx      # CRM results table with status badges
│   │   │   └── StepIndicator.tsx # Step progress indicator
│   │   ├── lib/
│   │   │   ├── api.ts            # API client functions
│   │   │   └── types.ts          # Shared TypeScript types
│   │   └── page.tsx
│   └── .env.local
└── backend/           # Express API (port 3001)
    ├── src/
    │   ├── routes/
    │   │   └── import.ts         # POST /api/preview, POST /api/import
    │   ├── services/
    │   │   ├── csvParser.ts      # CSV parsing + chunking
    │   │   └── aiExtractor.ts    # Claude AI extraction + retry logic
    │   ├── types.ts              # CRM record types
    │   └── index.ts              # Express app entry point
    └── .env
```

## Setup

### Prerequisites

- Node.js 18+
- An [Anthropic API key](https://console.anthropic.com/)

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
npm run dev
```

### Frontend

```bash
cd frontend
npm install
# .env.local is pre-configured for localhost:3001
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

### Backend (`backend/.env`)

| Variable          | Description                        | Default                     |
|-------------------|------------------------------------|-----------------------------|
| `ANTHROPIC_API_KEY` | Your Anthropic API key (**required**) | —                         |
| `PORT`            | Port for the Express server        | `3001`                      |
| `FRONTEND_URL`    | Allowed CORS origin                | `http://localhost:3000`     |

### Frontend (`frontend/.env.local`)

| Variable               | Description              | Default                   |
|------------------------|--------------------------|---------------------------|
| `NEXT_PUBLIC_API_URL`  | Backend API base URL     | `http://localhost:3001`   |

## API Endpoints

### `POST /api/preview`

Parses a CSV file and returns headers + rows. No AI processing.

**Request:** `multipart/form-data` with `file` field (CSV, max 10MB)

**Response:**
```json
{
  "headers": ["Full Name", "Phone Number", "Email Address"],
  "rows": [{ "Full Name": "John Doe", ... }],
  "totalRows": 150
}
```

### `POST /api/import`

Parses CSV, runs AI extraction in batches, returns CRM records.

**Request:** `multipart/form-data` with `file` field (CSV, max 10MB)

**Response:**
```json
{
  "records": [
    {
      "created_at": "2026-05-13 14:20:48",
      "name": "John Doe",
      "email": "john.doe@example.com",
      "country_code": "+91",
      "mobile_without_country_code": "9876543210",
      "company": "GrowEasy",
      "city": "Mumbai",
      "state": "Maharashtra",
      "country": "India",
      "lead_owner": "",
      "crm_status": "GOOD_LEAD_FOLLOW_UP",
      "crm_note": "",
      "data_source": "",
      "possession_time": "",
      "description": ""
    }
  ],
  "total_imported": 5,
  "total_skipped": 1,
  "skipped_records": [
    { "row": 6, "reason": "No email or mobile number found", "data": {} }
  ]
}
```

### `GET /health`

Health check endpoint.

## How the AI Works

The system sends CSV batches to Claude with a detailed system prompt that:

1. **Maps columns intelligently** — recognizes "Phone Number", "Mobile", "Contact", "Tel", etc. as the mobile field
2. **Normalizes CRM status** — "interested" → `GOOD_LEAD_FOLLOW_UP`, "not picked up" → `DID_NOT_CONNECT`, etc.
3. **Splits compound fields** — parses "Mumbai, Maharashtra, India" into city/state/country
4. **Handles multiple contacts** — puts the first email/phone in the main field, appends the rest to `crm_note`
5. **Skips invalid records** — records with no email AND no phone are skipped
6. **Validates enums** — `crm_status` and `data_source` are constrained to allowed values only

## Docker

```bash
# Build and run both services
docker-compose up --build
```

## Deployment

- **Frontend** → Vercel (`cd frontend && vercel deploy`)
- **Backend** → Railway / Render (set `ANTHROPIC_API_KEY` in the platform's env settings)

After deploying the backend, update `NEXT_PUBLIC_API_URL` in your frontend deployment to point to the backend URL.

## Sample CSV Formats Supported

The AI can handle any of these and more:

- `Name` / `Full Name` / `Lead Name` / `Customer Name`
- `Phone` / `Mobile` / `Contact Number` / `Phone Number` / `Tel`
- `Email` / `Email Address` / `E-mail` / `Contact Email`
- `Company` / `Organization` / `Business` / `Firm`
- `Location` / `City, State, Country` / `Address`
- `Status` / `Lead Status` / `Stage` / `Disposition`
- `Notes` / `Remarks` / `Comments` / `Follow-up Notes`
