# Backend setup

This folder is a separate Node.js/Express backend scaffold for the Employee Leave & Shift Roster Management System. It does not change the existing HTML, CSS or frontend JavaScript.

## Requirements

- Node.js 18 or newer
- MySQL Server
- npm (included with Node.js)

## Install and configure

Open a terminal in this `backend` folder and run:

```powershell
npm install
Copy-Item .env.example .env
```

Edit `.env` with your local MySQL host, username, password and database name. Create the database in MySQL if it does not exist yet:

```sql
CREATE DATABASE employee_leave_roster
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

No tables or migrations are created by this scaffold.

## Start the server

For development with automatic restarts:

```powershell
npm run dev
```

For a normal start:

```powershell
npm start
```

The server uses `http://localhost:3000` by default. Change `PORT` in `.env` to use another port.

## Health-check APIs

- `GET http://localhost:3000/api/health` checks that Express is running. It does not require MySQL to be available.
- `GET http://localhost:3000/api/health/database` runs a lightweight `SELECT 1` query to check MySQL connectivity. The configured database must exist.

## Module structure

- `config/database.js`: reusable MySQL connection pool and connectivity check.
- `controllers/healthController.js`: health-check request handlers.
- `routes/`: health routes plus separate route scaffolds for authentication, employees, shifts, leave, availability, dashboard and reports.
- `middleware/notFound.js`: consistent JSON response for unknown API routes.
- `middleware/errorHandler.js`: logs server errors and returns a safe JSON error response.
- `server.js`: Express setup, CORS, JSON parsing, API route mounting and startup.
- `.env.example`: example environment variables. Keep real credentials in `.env`, not in source control.

Only the health-check endpoints are implemented at this stage. Module-specific controllers, API operations and database tables can be added in the next development step. `bcrypt` is included for future password hashing; no authentication flow or user table is created yet.
