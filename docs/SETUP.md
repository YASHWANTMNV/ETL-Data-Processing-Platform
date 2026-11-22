# Installation & Local Setup Guide

## 1. Prerequisites
Ensure you have the following installed on your host machine:
- **Python:** 3.11+
- **Node.js:** v18+ (Node 20+ recommended)
- **npm:** v9+
- **Git:** Latest
- **Docker Desktop & Docker Compose:** For containerized multi-service deployment.
- **Supabase Account:** Access to your Supabase project (URL, service role key, PostgreSQL pooler credentials).

---

## 2. Environment Configuration

1. Clone or navigate to the repository root:
   ```bash
   cd "d:/ETL Pipeline"
   ```

2. Copy the environment configuration template:
   ```bash
   cp .env.example .env
   ```

3. Update `.env` with your Supabase credentials:
   - `SUPABASE_URL`: e.g. `https://txnsjmgazynpcqrqwvfm.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY`: Service role secret (`sb_secret_...` or JWT)
   - `SUPABASE_DB_URL`: e.g. `postgresql://postgres.txnsjmgazynpcqrqwvfm:[YOUR-PASSWORD]@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres`
   - `DATABASE_URL`: Standardized to match `SUPABASE_DB_URL`.

---

## 3. Running with Docker Compose (Production Topology)

To start the streamlined 3-service stack (`backend`, `etl-worker`, `frontend`):

```bash
docker compose up --build -d
```

### Checking Service Status
```bash
docker compose ps
```

### Accessing Platform Endpoints
- **Frontend Dashboard:** [http://localhost:5173](http://localhost:5173)
- **FastAPI Backend Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **FastAPI Health Endpoint:** [http://localhost:8000/api/health](http://localhost:8000/api/health)

---

## 4. Running Services Locally for Development

### A. Backend Setup
1. Create and activate a Python virtual environment:
   ```bash
   python -m venv .venv
   # Windows PowerShell:
   .\.venv\Scripts\Activate.ps1
   # macOS / Linux:
   source .venv/bin/activate
   ```

2. Install dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```

3. Run database migrations:
   ```bash
   cd backend
   alembic upgrade head
   cd ..
   ```

4. Start the FastAPI development server:
   ```bash
   uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
   ```

### B. Dedicated Python ETL Worker Setup
Run the worker daemon in a separate terminal window:
```bash
python backend/worker_main.py
```

### C. Frontend Setup
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start Vite development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 5. Running Automated Test Suites

### Backend Unit & Integration Tests (pytest)
```bash
.\.venv\Scripts\pytest backend/tests -v
```

### Data Processing Unit Tests (pytest)
```bash
.\.venv\Scripts\pytest spark/tests -v
```

### Frontend Production Build Verification
```bash
cd frontend
npm run build
```
