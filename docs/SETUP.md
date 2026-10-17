# Installation & Local Setup Guide

## 1. Prerequisites
Ensure you have the following installed on your host machine:
- **Python:** 3.11+
- **Node.js:** v18+ (Node 20+ recommended)
- **npm:** v9+
- **Git:** Latest
- **Docker Desktop & Docker Compose:** Optional for containerized deployment, recommended for MySQL and Airflow.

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

3. Update `.env` with your desired configuration:
   - Provide your Supabase project URL and service role key if cloud storage is ready.
   - Adjust MySQL username and password if using an external MySQL server.

---

## 3. Running with Docker Compose (Recommended)

To start the complete platform stack (Frontend, Backend, MySQL, Airflow Webserver, Airflow Scheduler):

```bash
docker compose up -d
```

### Checking Service Status
```bash
docker compose ps
```

### Accessing Platform Endpoints
- **Frontend Dashboard:** [http://localhost:5173](http://localhost:5173)
- **FastAPI Backend Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **FastAPI Health Endpoint:** [http://localhost:8000/api/health](http://localhost:8000/api/health)
- **Apache Airflow Webserver:** [http://localhost:8080](http://localhost:8080) (Default user: `admin`, pass: `admin_password`)
- **MySQL Warehouse Port:** `localhost:3306`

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

### B. Frontend Setup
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
# Run all backend tests
.\.venv\Scripts\pytest backend/tests -v
```

### PySpark Unit Tests (pytest)
```bash
# Run schema inference and validator tests
.\.venv\Scripts\pytest spark/tests -v
```

### Frontend Smoke Tests (Vitest)
```bash
cd frontend
npm test
```

### Frontend Production Build Verification
```bash
cd frontend
npm run build
```
