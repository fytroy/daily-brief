# Brief — Daily One-Screen iPhone Briefing (PWA)

A calm, single-screen personal dashboard built as an offline-capable iPhone Progressive Web App with React, TypeScript, and Vite.

## What's Inside
- **Live Weather (Open-Meteo, no API key):** Current temperature, high/low, rain probability, wind speed, feels-like, and 5-step hourly strip. Supports city search or GPS.
- **Top 3 Daily Tasks:** Hard-capped at 3 daily priorities with one-tap completion and automatic next-day rollover (archives finished tasks, keeps unfinished ones).
- **Habit Check-in:** Daily tappable habit tiles with live streak counters and a 7-day completion dot strip.
- **Personal Metrics:** Quick-increment counters (Water, Daily Spend, plus any custom metrics you add) and a 1–5 Energy check-in.
- **Pulse & Notes:** Compact tabbed feed switching between **Headlines** (Hacker News top stories or your own RSS URL), **FX Snapshot** (live exchange rates), and a **Daily Note** scratchpad.
- **Auto Light / Dark iOS Glass UI:** Follows iPhone Light/Dark mode automatically, with a 3-state override (`System`, `Light`, `Dark`) inside Settings.

## Run Locally
```bash
npm install
npm run dev
```
Open the shown **Network** URL on your iPhone (same Wi-Fi) to test right away.

## Install on Your iPhone (Full-Screen App)
1. Deploy the `dist/` folder for free (e.g. **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages** — Vite is already configured with `base: './'`).
2. Open the deployed HTTPS URL in **Safari** on your iPhone.
3. Tap the **Share** button → **Add to Home Screen** → **Add**.
4. Launch **Brief** from your Home Screen like a native app (full-screen, offline-ready, data saved locally with JSON export/import in Settings).
