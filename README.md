# LifeOS

A flagship personal operating system for **money, learning, planning, habits, and communication**, built with an offline-first architecture, exact integer paise math, optional Supabase Cloud Sync, and authenticated Gemini AI workflows.

## Core Modules

- **Overview** — Bento pulse dashboard with live day progress, 7-day spending sparkline, radial priority ring, habit streak tracker, Attention Center, and a lazy **3D Breathing Core Orb**.
- **Money Manager** — Exact integer paise accounting (`src/utils/moneyCalculations.ts`), interactive **Spending Breakdown** Pie/Donut chart, **Daily Note Parser**, hardened **Bank Statement (CSV / PDF)** importer (`pdfjs-dist` lazy chunk), **Clarify Miscellaneous** 1-by-1 workflow with Udhaar & split-bill sync, **Custom Date-Range Reports** (Print/A4 PDF, Direct PDF via `jspdf`, RFC-4180 CSV, WhatsApp text summary), Merchant Rules, Monthly Budgets, and **Money AI Copilot**.
- **Academic Tutor** — Zero-to-pro prerequisite roadmaps (2D & lazy 3D knowledge graph), interactive Socratic lessons, understanding quizzes, and a searchable **Revision Vault**.
- **Day Planner** — Live time-slot routine timeline, Top 3 non-negotiable priorities, 25m/50m focus timer, backlog inbox, reusable routine templates, rollover tracking, and optional AI auto-scheduling.
- **Habits (Productivity)** — Tap-first daily check-ins, auto-sync from Planner/Tutor, Rest Day streak freeze, 30-day heatmap (plus lazy 3D voxel matrix & water cylinder), 7-day focus trends, and weekly AI review.
- **Studio** *(lazy-loaded)* — **Smart Notes** (dictation + AI polish + 1-click Day Planner tasks), **Daily Vlog Vault** (on-device **IndexedDB** video storage, keyframe extraction, timestamp chapters, delivery checks), **English Communication Coach** (Telugu-context tips toggle, 6-dimension scorecard, filler heatmap, 3-level rewrites, TTS, Shadow drill, 1-turn roleplay), and **Progress & Word/Mistake Bank** with spaced repetition.
- **`Ctrl + K` Command Palette** — Raycast-style keyboard launcher for pages, Money months, quick actions, Studio shortcuts, theme switching, and 3D motion toggles.

## Design System

- **Obsidian Aurora (Dark)** (`#07090F` canvas) & **Alabaster Daylight (Light)** (`#F6F7FB` canvas), with `System` sync and dynamic `<meta name="theme-color">`.
- **Typography**: `Plus Jakarta Sans` (display), `Inter` (UI + `tabular-nums` `₹` currency), and `JetBrains Mono` (Ref IDs & keycaps).
- **3D Visuals**: Lazy-loaded Three.js **Ambient Aurora Shader** backdrop (palette adapts per tab), **Overview Breathing Core Orb**, **Spending Torus 3D**, and smart mobile defaults (`Full` / `Subtle` / `Off`, DPR capped on mobile, respects `prefers-reduced-motion`, automatic CSS mesh fallback on `webglcontextlost`).

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Lucide React
- **Charts & 3D**: Recharts, Three.js, React Three Fiber, Drei *(lazy-chunked)*
- **Documents & Media**: `pdfjs-dist` *(local worker synced via `scripts/ensure-pdf-worker.mjs`)*, `jspdf` + `jspdf-autotable`, IndexedDB, Web Audio / MediaRecorder
- **Cloud & AI**: Supabase Auth + Postgres (strict RLS + same-origin `/supabase` proxy), Vercel Serverless Function (`/api/gemini` authenticated proxy), Google Gemini API

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Fill in your local environment variables:
   - `VITE_GEMINI_API_KEY` — **local dev only** (`npm run dev`). **Never** add `VITE_GEMINI_API_KEY` in Vercel production.
   - `VITE_SUPABASE_URL` — your Supabase project origin (`https://<project-ref>.supabase.co`).
   - `VITE_SUPABASE_PUBLISHABLE_KEY` — your Supabase anon/publishable key.
4. Start the dev server:
   ```bash
   npm run dev
   ```
   *(Works completely offline in `localStorage` + `IndexedDB` even if Supabase env vars are omitted.)*

## Supabase SQL Migration Order

Run these idempotent scripts in **Supabase Dashboard → SQL Editor** in order:

1. `supabase_schema.sql` — core tables & strict RLS (`auth.uid() = user_id`)
2. `supabase_migration_money_ai.sql` — custom categories & monthly category budgets
3. `supabase_migration_clarify_misc.sql` — optional clarification, Udhaar-link, and split metadata columns
4. `supabase_migration_studio.sql` — lightweight Studio metadata tables (raw video blobs remain strictly on-device in IndexedDB)

## Vercel Deployment

Configure these environment variables in **Vercel → Project Settings → Environment Variables**:

- `GEMINI_API_KEY` *(server-only, kept hidden from client bundles)*
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `GEMINI_MODEL` *(optional override, defaults to `gemini-3.8-flash`)*

> **Security**: Production requests to `/api/gemini` strictly require `POST` + a verified Supabase user session (`Authorization: Bearer <access_token>`), validate models & Studio modes against server allowlists, enforce a `4.2 MB` payload ceiling (`413`), and sanitize upstream errors. **Do NOT set `VITE_GEMINI_API_KEY` in Vercel.**

## Mobile PWA Install

LifeOS ships with a polished `manifest.webmanifest`, opaque `180×180` Apple touch icon, `192×192` & `512×512` raster icons, and a `512×512` maskable icon:

- **Android (Chrome)**: Open your deployed URL → tap **⋮ Menu** → **Add to Home screen / Install app**.
- **iPhone (Safari)**: Open your deployed URL → tap **Share** → **Add to Home Screen**.

## Verification Commands

```bash
node scripts/verify-money.mjs
node scripts/verify-studio.mjs
npm run build
npm run lint
```
