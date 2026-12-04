# Bus Booking

A full-stack passenger registration application built with **React (Vite)**, **Express**, and **PostgreSQL**.

## Features

- **Login with two roles**: Administrator and User. The signed session cookie survives server restarts. Permissions are enforced on the server:
  - **Admin** – registration, reports, area configuration, edits and deletes.
  - **User** – registration, saving passengers and reports; no Configuration tab and no edit/delete controls.
- **Event chooser after login**: pick **Advance Sewa** or **60th Maharashtra Sant Samagam** before opening registration. Each event has its own passenger register, journey dates, fares and reports. Use **Change** in the header to switch events later.
- Left **side menu** with three sections: Registration, Reports and Configuration (collapses to a horizontal bar on smaller screens).
- **Reports** tab: pick a single journey date or a from/to range using the calendar to list every passenger travelling on those dates. Compact, print-friendly output with a passenger count and pending-fare summary, plus a **Download Excel** button that exports the result as a styled `.xlsx` file (amounts stay numeric for summing).
- **Configuration** tab with an **Areas** list: add or delete pickup areas. The Area field in Registration (both Common details and each passenger card) is a dropdown populated from this list.
- Passenger **Type** field after Gender: `Satsang` or `Sewadal`.
- A custom calendar popup replaces the native date inputs: **Single** picks one date, **Range** picks a start and end date (expanded into consecutive dates, e.g. 31-Dec-2026 → 02-Jan-2027), and **Multiple** lets you click several separate dates (e.g. 31-Dec-2026 then 02-Jan-2027). Past dates remain selectable. Multi-date journeys keep one fare row per journey date.
- Common fields (Contact, Area, Journey Type and dates) prefilled into every new passenger, with per-field overrides.
- **Add More Passenger** opens a new passenger card while the previously entered card keeps its data; each card is validated and all cards are saved together.
- **Fare guidance** at ₹190 per travel day (defined by `FARE_PER_DAY` in `client/src/utils/passenger.js`): as soon as journey dates are selected, a calculated-fare strip appears (e.g. 4 days = ₹760). Fare Amount is **never filled automatically** — the user enters it manually or clicks **Use ₹760** to apply the calculated value. Pending passengers keep the amount cleared.
- Dynamic fare fields driven by Fare Status:
  - **Pending** – Fare Amount disabled/cleared; Payment Date and Transaction ID hidden.
  - **Cash / Partial** – Fare Amount and Payment Date required.
  - **Online** – Fare Amount and Payment Date required, plus Transaction ID.
- Commit all passenger cards in one **Save Passengers** request (single DB transaction).
- Saved passengers list with **Edit** and **Delete** (administrator only).
- Server-side validation mirroring the UI rules; parameterized SQL queries.

## Prerequisites

- Node.js 18+
- npm 9+
- PostgreSQL 13+ (running locally or reachable remotely)

## Setup

1. Install dependencies once from the project root:

   ```bash
   npm install
   ```

2. Create the database in PostgreSQL:

   ```sql
   CREATE DATABASE bus_booking;
   ```

3. Create your environment file (on Windows: `copy .env.example .env`) and set `DATABASE_URL` to your database.

4. Apply the schema:

   ```bash
   npm run db:setup
   ```

5. Start both servers:

   ```bash
   npm run dev
   ```

   - Frontend: <http://localhost:5173>
   - API health check: <http://localhost:5000/api/health>

## Login

Open the app and log in with either account. The login screen has quick-fill buttons for both roles.

| Role | Username | Password | Can do |
| --- | --- | --- | --- |
| Administrator | `admin` | `admin123` | Everything: registration, reports, areas, edit/delete |
| User | `user` | `user123` | Registration, saving passengers, reports |

Override these defaults in `.env` with `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `USER_USERNAME`, `USER_PASSWORD` and `SESSION_SECRET`. Sessions are signed cookies (8 hours) and stay valid across server restarts as long as `SESSION_SECRET` is unchanged.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Run Express (`:5000`) and Vite (`:5173`) together |
| `npm run build` | Build the production React bundle into `client/dist` |
| `npm start` | Run the Express API (serves `client/dist` when it exists) |
| `npm run db:setup` | Create/update the `areas`, `passengers` and `passenger_journey_dates` tables using `server/schema.sql` |

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check server and DB connectivity |
| POST | `/api/auth/login` | Log in and receive a session cookie |
| POST | `/api/auth/logout` | Clear the session cookie |
| GET | `/api/auth/me` | Get the logged-in user |
| GET | `/api/passengers?eventKey=advance-sewa` | List saved passengers for one event |
| GET | `/api/passengers/by-date?from=YYYY-MM-DD&to=YYYY-MM-DD&eventKey=advance-sewa` | List event passengers whose journey dates overlap the range (`to` optional, defaults to `from`) |
| GET | `/api/passengers/:id` | Fetch one passenger |
| POST | `/api/passengers` | Create one passenger |
| POST | `/api/passengers/batch` | Create several passengers atomically |
| PUT | `/api/passengers/:id` | Update one passenger |
| DELETE | `/api/passengers/:id` | Delete one passenger |
| GET | `/api/areas` | List configured areas |
| POST | `/api/areas` | Add an area (`{ "name": "..." }`) |
| DELETE | `/api/areas/:id` | Delete an area |

All endpoints except `/api/health` and `/api/auth/login` require the session cookie. `POST /api/areas`, `DELETE /api/areas/:id` and `DELETE /api/passengers/:id` are administrator-only (403 for a user). A missing or expired session returns HTTP 401.

`eventKey` accepts `advance-sewa` or `sant-samagam` and defaults to `advance-sewa` when omitted. Passenger create/update payloads must include the event key; existing rows were migrated to `advance-sewa`.

Validation errors return HTTP 400 with `{ "error": { "message": "...", "details": { "field": "..." } } }`. For batch requests, `details` is keyed by the passenger index. Duplicate passenger/date registrations within the same event return HTTP 409; the same passenger and date can be registered independently in another event.

## Notes

- `npm run db:setup` seeds a few default areas (City Centre, Bus Stand, Railway Station, Main Market). Delete or add to them from the Configuration tab. Deleting an area clears that selection from the open form; already-saved passengers keep their recorded area.
- Common field values are stored in the browser's `localStorage`, so they persist on that device only. A successful save or **Clear All** clears them along with the passenger cards, ready for the next booking. The last selected event is also remembered until logout, after which the event chooser appears again.
- Duplicate prevention matches the same passenger name, contact and journey date inside one event. The same passenger can have a completely separate registration in the other event.
- While editing a saved passenger, the form shows **Update Passenger** and **Cancel** instead of the add/save actions. Staged passengers are kept aside during editing.
- The production build is served by Express from `client/dist`, so a single `npm start` is enough after `npm run build`.
