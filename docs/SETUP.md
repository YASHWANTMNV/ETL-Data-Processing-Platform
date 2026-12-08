# Local Installation & Setup Guide

## 1. Prerequisites
Ensure you have the following installed on your machine:
- **Python:** 3.11+
- **Node.js:** 18+ (Node 20+ recommended) & npm
- **MySQL Server:** 8.0+

---

## 2. MySQL Database Setup

1. Start your local MySQL service (e.g., Windows Services `MySQL80` or via command line).
2. Create the database and import the foundational schema:
   ```bash
   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS etl_platform;"
   mysql -u root -p etl_platform < database/schema.sql
   ```
3. Verify that the tables were created:
   ```bash
   mysql -u root -p -e "USE etl_platform; SHOW TABLES;"
   ```
   You should see 12 tables (7 foundational + 5 ETL Platform 2.0 Phase 1):
   - `datasets`
   - `pipeline_registry`
   - `pipeline_runs`
   - `pipeline_run_details`
   - `data_quality_reports`
   - `transformation_logs`
   - `quarantined_records`
   - `dataset_profiles`
   - `column_profiles`
   - `quality_rules`
   - `quality_assessments`
   - `quality_rule_results`

   > Note: If upgrading an existing v1.0 database while preserving all data, run `database/migrations/002_etl_platform_2_phase1.sql`.

---

## 3. Backend Setup (FastAPI)

1. Navigate to the project root:
   ```bash
   cd "D:\ETL Pipeline"
   ```

2. Configure `.env`:
   ```bash
   cp .env.example .env
   ```
   Verify MySQL credentials:
   ```env
   MYSQL_USER=root
   MYSQL_PASSWORD=your_password
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_DATABASE=etl_platform
   ```

3. Activate Python virtual environment and install dependencies:
   ```powershell
   # Windows PowerShell
   .\.venv\Scripts\activate
   pip install -r backend/requirements.txt
   ```

4. Run the FastAPI development server:
   ```powershell
   cd backend
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```

---

## 4. Frontend Setup (React + Vite)

1. Open a new terminal and navigate to `frontend`:
   ```bash
   cd "D:\ETL Pipeline\frontend"
   ```

2. Install npm dependencies (if not already installed):
   ```bash
   npm install
   ```

3. Start Vite dev server:
   ```bash
   npm run dev
   ```

4. Access the application in your browser:
   - **Frontend UI:** `http://localhost:5173`
   - **FastAPI OpenAPI Swagger:** `http://127.0.0.1:8000/docs`
   - **API Health:** `http://127.0.0.1:8000/api/health`

---

## 5. Running the Test Suite

```powershell
# Run all backend tests (unit, integration, and e2e live datasets):
.\.venv\Scripts\pytest backend/tests -v

# Verify production frontend build:
cd frontend
npm run build
```
