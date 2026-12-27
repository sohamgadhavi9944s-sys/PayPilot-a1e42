# PayPilot

PayPilot is a small-business workspace for keeping leads, invoices, and follow-ups moving. The app is built with React, TypeScript/TSX, and Vite. It includes a local demo mode so the core workflow works without cloud credentials.

## Run locally

```sh
npm install
npm run dev
```

The development command starts Vite and the private, local API server together. The API server binds to `127.0.0.1`; Vite proxies `/api` requests to it. For a production build, run `npm run build` and then `npm start` (the server binds to `0.0.0.0` by default; set `HOST` to override).

## Deploy your own copy

| Free host | Link |
| --- | --- |
| Vercel | [Deploy with Vercel](https://vercel.com/new/clone?repository-url=https://github.com/sohamgadhavi9944s-sys/paypilot) |
| Netlify | [Deploy to Netlify](https://app.netlify.com/start/deploy?repository=https://github.com/sohamgadhavi9944s-sys/paypilot) |

The Netlify button creates a public PayPilot demo. Supabase and Gemini credentials can be entered under the host's environment settings after deployment.

## What works

- Add and search leads; track New, Contacted, Proposal, and Client stages.
- Create invoices with invoice numbers, tax, totals, due dates, and payment status.
- Mark invoices paid, see automatically calculated outstanding/overdue totals, and track due-date follow-ups.
- Open a print-ready invoice and use the browser's **Save as PDF** option to download a PDF.
- Create and complete reminders, review analytics, and save demo work in browser storage.
- Chat with NOVA for navigation and workspace summaries in demo mode. NOVA drafts are never sent automatically.

Demo data uses reserved `.example` email addresses. The app does not send email or process payments.

## Enable Supabase accounts and Gemini

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your Supabase project's URL and publishable/anon key. The browser key is intentionally public; the database is protected by row-level security.
2. Run `supabase/schema.sql` in the Supabase SQL editor. It creates one JSONB workspace per authenticated user and policies that restrict reads and writes to that user.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` on the server as well, then set `GEMINI_API_KEY` and optionally `GEMINI_MODEL`.
4. Restart `npm run dev`, create an account, and sign in. NOVA sends requests to the local Node API, which verifies the user's Supabase access token before calling Gemini. Keep the Gemini key server-side; never use a `VITE_` prefix for it.

With these settings absent, the app stays in local demo mode and NOVA provides contextual, built-in guidance. Gemini requests require an authenticated Supabase session. The API limits request size and frequency and does not log prompts or keys.

## Boundaries

This starter does not schedule background email reminders, send client emails, process payments, or provide a client portal. Those require external delivery/payment services and deployment-specific credentials. Invoice PDFs are generated through the browser's print-to-PDF flow.
