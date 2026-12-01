# Warehouse Management System - Frontend

A React and TypeScript application for warehouse inventory management, pallet operations, occupancy monitoring and role-based user administration.

## Live deployment

- Frontend: https://warehouse-management-dei.pages.dev/
- Backend health check: https://ananyapal.pythonanywhere.com/api/health/
- Backend repository: https://github.com/ananyapal/warehouse-api

The frontend is hosted on Cloudflare Pages and the Django REST API on PythonAnywhere with persistent SQLite storage.

## Technology stack

React, TypeScript, Vite, CSS and Playwright.

## Features

- Interactive 5×5 warehouse map and pallet details.
- Pallet loading and unloading.
- Shuttle status and battery monitoring.
- Seven-day occupancy dashboard.
- Role-based access and user administration.
- Automatic warehouse refresh every three seconds.
- Responsive desktop and mobile layout.

## Demo accounts

| Username | Role |
|---|---|
| demo_admin | Administrator |
| demo_auditor | Auditor |
| demo_technician | Technician |

Hosted passwords are provided separately through the submission form.

## Local setup

Development and testing were performed using Node.js 22.13.1 and npm 11.0.0.

First, initialize and start the backend by following the [Backend Setup Instructions](https://github.com/ananyapal/warehouse-api/blob/main/README.md).

Install dependencies and start the frontend:

```bash
npm install
npm start
```

- Default frontend URL: http://localhost:5173
- Default backend URL: http://127.0.0.1:8000

## Environment variables

| Variable | Purpose |
|---|---|
| VITE_API_BASE_URL | Backend base URL |
| HOST | Development server hostname |
| PORT | Development server port |
| API_BASE_URL | Backend URL for automated tests |
| UI_BASE_URL | Frontend URL for automated tests |
| BASE_URL | Alternative frontend test URL |
| PLAYWRIGHT_JSON_OUTPUT_FILE | JSON test report destination |

An example configuration is available in `.env.example`.

## Production build

Configure `VITE_API_BASE_URL` for the target backend and execute:

```bash
npm run build
```

Production files are generated in `dist/`.

## Automated testing

Ensure both applications are running and the backend database is seeded with the evaluation accounts.

Configure the following environment variables:

- EVAL_ADMIN_USERNAME
- EVAL_ADMIN_PASSWORD
- EVAL_AUDITOR_USERNAME
- EVAL_AUDITOR_PASSWORD
- EVAL_TECHNICIAN_USERNAME
- EVAL_TECHNICIAN_PASSWORD

Install Chromium and run the tests:

```bash
npx playwright install chromium
npm test
```

Tests run noninteractively, with a JSON report generated at `playwright-results.json` or the configured output path.

All three Playwright end-to-end tests passed locally, covering administrator access, auditor permissions, technician pallet operations and cross-session updates.

## Documentation

- [System Design](./DESIGN.md) — Architecture, design decisions and limitations.
- [AI Usage Disclosure](./AI_USAGE.md) — AI-assisted development and verification.
- [Backend Documentation](https://github.com/ananyapal/warehouse-api/blob/main/README.md) — Backend setup and configuration.