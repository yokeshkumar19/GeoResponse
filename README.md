# GeoResponse — Agentic AI-Powered Disaster Assessment & Response System

Initial foundational architecture for the disaster assessment and geospatial intelligence platform.

## Project Structure

```
.
├── backend/                  # Python FastAPI service
│   ├── app/
│   │   ├── api/              # Versioned API routers & endpoints
│   │   ├── core/             # Configuration & environment settings
│   │   ├── schemas/          # Pydantic response/request models
│   │   └── main.py           # FastAPI application entrypoint
│   ├── .env.example
│   └── requirements.txt
└── frontend/                 # React + TypeScript + Vite + Tailwind CSS
    ├── src/
    │   ├── components/       # Layout shell & dashboard components
    │   ├── lib/              # Typed API client
    │   ├── pages/            # Route/view pages
    │   ├── types/            # TypeScript domain & API types
    │   ├── App.tsx
    │   └── main.tsx
    ├── .env.example
    ├── package.json
    └── vite.config.ts
```

## Getting Started

### 1. Start the Backend (FastAPI)

From the repository root:

```powershell
# Activate virtual environment
.\backend\.venv\Scripts\Activate.ps1

# Run FastAPI with hot reload on port 8000
uvicorn app.main:app --app-dir backend --reload --host 0.0.0.0 --port 8000
```

- API Docs (Swagger UI): `http://localhost:8000/docs`
- Health Endpoint: `http://localhost:8000/api/v1/health`
- System Status Endpoint: `http://localhost:8000/api/v1/system/status`

### 2. Start the Frontend (React + Vite)

In a separate terminal:

```powershell
cd frontend
npm run dev
```

- Dashboard URL: `http://localhost:5173`
- Vite proxies `/api/*` requests to `http://localhost:8000` in development.
