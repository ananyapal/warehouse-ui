# Warehouse Management System - Frontend

A React and TypeScript application for warehouse inventory management, pallet operations, occupancy monitoring and role-based user administration.

## Technology stack

- React
- TypeScript
- Vite
- CSS
- Playwright

## Features

- Interactive 5×5 warehouse map.
- Pallet details and load/unload operations.
- Shuttle status and battery information.
- Seven-day occupancy dashboard.
- Role-based navigation and user management.
- Automatic warehouse refresh every three seconds.

## Local setup

Use a Node.js version compatible with the installed Vite release. The Django backend must be running before using the application.
Local development and testing were performed using Node.js 22.13.1 and npm 11.0.0.

```bash
npm install
npm start
```

Default frontend URL: http://localhost:5173

Default backend URL: http://127.0.0.1:8000

## Environment variables

| Variable | Purpose |
|---|---|
| VITE_API_BASE_URL | Backend base URL |
| HOST | Development server hostname |
| PORT | Development server port |
| API_BASE_URL | Backend URL used by automated tests |
| UI_BASE_URL | Frontend URL used by automated tests |
| BASE_URL | Alternative frontend test URL |
| PLAYWRIGHT_JSON_OUTPUT_FILE | JSON test report destination |

## Production build

```bash
npm run build
```

Generated production files are available in `dist/`.

## Automated testing

Install Chromium:

```bash
npx playwright install chromium
```

Provide local evaluation credentials through the following environment variables:

- EVAL_ADMIN_USERNAME
- EVAL_ADMIN_PASSWORD
- EVAL_AUDITOR_USERNAME
- EVAL_AUDITOR_PASSWORD
- EVAL_TECHNICIAN_USERNAME
- EVAL_TECHNICIAN_PASSWORD

Ensure both the frontend and backend are running and the backend database has been seeded.

Execute:

```bash
npm test
```

The tests run noninteractively using Chromium. A complete JSON report is written to `playwright-results.json` unless an alternative output path is supplied.

## Recorded test results

Local execution on November 30, 2026:

| Test | Result |
|---|---|
| Admin warehouse, dashboard and user account access | Passed |
| Auditor read-only warehouse access | Passed |
| Technician load/unload and cross-session refresh | Passed |

Two consecutive successful runs completed in 14.8 seconds and 13.5 seconds respectively.

An earlier run failed because of missing Playwright configuration and relative URL navigation. These issues were corrected before the successful runs.

## Additional documentation

- `DESIGN.md`: Architecture, implementation decisions and limitations.
- `AI_USAGE.md`: AI-assisted development workflow and verification.

Backend repository and hosted application links will be added before submission.