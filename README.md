# CEA Reserve

**Event-space reservations for Howard University's College of Engineering and Architecture.**

Students and organizations request a room. The app checks the request as they type, blocks double bookings and recommends rooms that fit. The Dean's Office reviews each request in one place, and approved events automatically notify the IT, custodial and security teams.

Built by **Backend Builders (Group 2)** for CSCI-492 Senior Project II.

- **Live app:** https://cea-reserve-480349600071.us-east1.run.app
- **User guide:** [`docs/USER_GUIDE.md`](docs/USER_GUIDE.md)
- **Architecture and decisions:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## Features

| Area         | What it does                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Requests     | Request form with live validation; required advisor name, email and approval                                     |
| Availability | Only free rooms are offered; the server refuses a double booking (HTTP 409)                                      |
| Rooms        | Room catalog with capacity, features and a live "Available now" badge; recommendations ranked by fit             |
| Risk         | Each request gets a low / medium / high risk score with reasons (attendance, external guests, after-hours, food) |
| Tracking     | "My Requests" dashboard with status and full history                                                             |
| Review       | Admin queue to approve, request changes or reject, with required feedback for the last two                       |
| Services     | Approval notifies IT (AV needs), custodial (food or large events) and security (guests, after-hours, crowds)     |
| Analytics    | Admin page with bookings and approved hours per room per month                                                   |
| Access       | Email and password sign-in; roles: student, advisor, admin, facilities                                           |

## Tech stack

- **App:** TanStack Start (React 19, TypeScript), Tailwind CSS, shadcn/ui
- **Server:** Node 22, inside the same TanStack Start app (`src/routes/api`, `src/server`)
- **Data:** Cloud Firestore through the Firebase Admin SDK (server only; browsers have no database access)
- **Hosting:** Google Cloud Run
- **Quality:** Vitest, Firestore emulator integration tests, Playwright, ESLint, Prettier, GitHub Actions

## Getting started

Requirements: Node 22, npm, and Java 21 or newer (for the Firestore emulator).

```bash
git clone git@github.com:joniabeje/backend-builders.git
cd backend-builders
npm ci

npm run emulators   # terminal 1: local Firestore, no credentials needed
npm run seed        # terminal 2: rooms, demo requests and one account per role
npm run dev         # app at http://localhost:8080
```

Demo accounts for local use are listed in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#local-development).

To try the UI without Firestore, run `VITE_USE_MOCKS=true npm run dev`. Data then lives in the browser only.

## Testing

| Command                    | What it runs                                                    |
| -------------------------- | --------------------------------------------------------------- |
| `npm test`                 | Unit tests (Vitest)                                             |
| `npm run test:coverage`    | Unit tests with a coverage report in `coverage/`                |
| `npm run test:integration` | API, auth and Firestore-rules tests on the emulator             |
| `npm run test:e2e`         | Playwright smoke tests (`npx playwright install chromium` once) |
| `npm run typecheck`        | TypeScript                                                      |
| `npm run lint`             | ESLint                                                          |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests with coverage, the build, the integration tests and the Playwright tests on every pull request and on `main`.

## Project structure

```
src/
  domain/      business rules shared by browser and server (validation, conflicts, risk, review)
  data/        reservation repositories and API clients used by the pages
  server/      server-only code: Firestore access, auth, reservations, notifications
  routes/      pages (/, /rooms, /reserve, /dashboard, /admin, /login) and api/ endpoints
  components/  UI components
  lib/         room catalog and helpers
e2e/           Playwright tests
docs/          architecture, OpenAPI spec, user guide, lab write-ups
scripts/       seed script
```

## Known limitations

- No password reset or email verification yet; Howard SSO would replace passwords.
- Service notifications are recorded and logged, not emailed yet.
- Open technical debt and risks are tracked in [`DEBT_AND_RISK.md`](DEBT_AND_RISK.md).

## Team

| Name               | Role                             |
| ------------------ | -------------------------------- |
| Nathnael Bereketab | Scrum Master, Software Developer |
| Jonathan Abeje     | Software Developer               |
| Giliad Dawite      | Software Developer               |
| Peter Collins      | Software Developer               |
