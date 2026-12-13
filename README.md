# Cyxhunter TNVS Pulse — Metro Manila

A deployable Node.js website that estimates TNVS driver-acceptance wait time and additional pickup arrival time across selected Metro Manila zones.

## Important accuracy note

This is an **experimental estimate**, not a live Grab/TNVS availability feed. No public, authorized real-time TNVS dispatch or driver-supply API is assumed. The initial model uses time-of-day, weekday, broad pickup-zone weighting, and manually selected weather/event conditions. It is calibrated against public Metro Manila traffic research as a proxy for pickup friction. Traffic congestion is not the same as driver availability.

Initial public research references:
- TomTom Traffic Index, Manila: https://www.tomtom.com/traffic-index/city/manila/
- Congressional Policy and Budget Research Department, Traffic Congestion in Metro Manila (2024): https://cpbrd.congress.gov.ph/wp-content/uploads/2024/10/FF2024-23-Traffic-Congestions-in-MM.pdf
- MMDA FOI portal: https://www.foi.gov.ph/agencies/mmda/

## Features

- 23 pickup zones in Metro Manila
- Date/time-aware booking estimate
- Separate estimated driver-acceptance wait and pickup-arrival time
- Rush-hour and Friday weighting
- Rain, heavy-rain, event, and holiday adjustment
- Optional Supabase community reports
- Responsive mobile/desktop interface
- Health endpoint: `/api/health`

## Run locally

Requires Node.js 20+.

```bash
npm install
npm start
```

Open http://localhost:3000

## Deploy to Render (free-tier compatible)

1. Create a new GitHub repository and upload these files.
2. In Render, choose **New + → Web Service** and connect the repository.
3. Runtime: Node.
4. Build command: `npm install`
5. Start command: `npm start`
6. Deploy. Render will provide the public URL.

No paid AI API is used. The app does not require an AI subscription.

## Enable community reports with Supabase

1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Render → your service → Environment, add:
   - `SUPABASE_URL` = your project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your service-role secret
4. Save changes and redeploy.

**Security:** Never place `SUPABASE_SERVICE_ROLE_KEY` in browser JavaScript, GitHub, or a public client bundle. Keep it only in Render environment variables. Do not commit `.env`.

Community reports are optional. Without Supabase, estimates still work; report submissions return a notice that community reporting is not enabled.

## API endpoints

- `GET /api/health`
- `GET /api/areas`
- `POST /api/estimate` — `{ "pickup": "Makati CBD", "datetime": "2026-12-14T08:00:00", "weather": "normal" }`
- `POST /api/reports` — submit community booking wait report
- `GET /api/reports/summary?pickup=Makati%20CBD`

## Improving accuracy

Before presenting estimates as reliable, collect timestamped booking observations by pickup zone and time band. At minimum, aim for 30–50 reports per zone/time band and track:
- time from search/request to driver acceptance
- time from acceptance to vehicle arrival
- successful match, no-driver result, and driver cancellation
- platform/service category (if user voluntarily supplies it)
- weather and special events

Then fit and validate separate models for acceptance time and pickup travel time. Compare predictions to actual outcomes (MAE/median absolute error and interval coverage). Clearly label sample size and model freshness.

Do not claim real-time supply, live Grab integration, or platform affiliation unless an authorized integration is implemented.


## V2 road distance and indicative fare

- Road distance is calculated by OSRM using OpenStreetMap's driving network.
- Current choices use representative area-centroid coordinates, not exact street addresses. Exact address/map-pin routing is a future enhancement.
- OSRM duration is a baseline route duration; the app applies a simple time/weather multiplier and does not receive live traffic speeds.
- Fare is indicative only, using configurable assumptions rather than official provider rates.

Optional Render environment variables: `ROUTING_BASE_URL`, `FARE_BASE_PHP` (default 65), `FARE_PER_KM_PHP` (default 25), `FARE_PER_MIN_PHP` (default 2), and `FARE_MINIMUM_PHP` (default 65), plus `DISTANCE_BUFFER_KM` (default 3). The displayed/chargeable distance adds the 3 km buffer to the OSRM road distance; the map geometry remains the OSRM route. The public OSRM demo server is for reasonable testing, not high-volume production; use a properly hosted routing service for production.


## V3 dashboard interface

V3 refreshes the interface to match the approved dashboard concept:
- Responsive navigation and branded hero section
- Booking wait, road distance, PHP fare, pickup estimate and trip-duration cards
- Fare/distance breakdown and booking insight
- OpenStreetMap route visualization using Leaflet
- Community report form accepts optional actual distance and fare
- Community report summary and share-result action

### Supabase V3 migration
Run the updated `supabase/schema.sql` in Supabase SQL Editor. It includes `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements for existing V1/V2 databases.

### Routing and fare limitations
The OSRM route currently runs between representative area-centroid coordinates, not exact door-to-door street addresses. OSRM duration is a baseline and is not live traffic. The displayed fare uses configurable sample assumptions and is not an official TNVS quote. Configure fare assumptions only after checking provider disclosures and label them as estimates.

The public OSRM demo server and public OpenStreetMap tile server are intended for reasonable use and testing, not guaranteed high-volume production. For public scale, host routing or use a contracted provider and observe their usage policies.


## V4.1 maintenance update
- Minimum fare default is now PHP 65.
- Chargeable distance continues to add 3 km to OSRM road distance by default.
- Routing requests use Node's native HTTPS client with a 15-second timeout and clearer connection errors instead of global fetch.
- Optional Render override: `FARE_MINIMUM_PHP=65`. If this variable is already set to 80 in Render, update it to 65 or remove it to use the new default.


## V4.2 trip-time adjustment

- Adds a fixed 16-minute allowance to the traffic/weather-adjusted OSRM trip duration.
- The displayed estimated trip-time range is calculated from this adjusted duration.
- The fare time component also uses the adjusted duration because the 16-minute allowance is included before fare calculation.
- This is a planning buffer, not live traffic measurement.
