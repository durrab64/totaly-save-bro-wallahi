# Firebase + Vercel Setup Guide

This document explains how to configure Firebase Cloud Firestore as the persistent backend for the Bleach Generator (Soul Reaper Generator) app deployed on Vercel.

---

## Overview

The app stores visitor "spiritual pressure" records in **Firebase Cloud Firestore** via Vercel Serverless Functions (`/api/`). Data persists across cold starts and deployments because Firestore is an external managed database.

---

## Phase 1 — Create Firebase Project

### 1. Create a Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project**.
3. Enter a project name (e.g., `soul-society-archives`).
4. Disable Google Analytics (optional, not needed for this app).
5. Click **Create project**.

### 2. Enable Cloud Firestore

1. In the Firebase Console left sidebar, go to **Build** → **Firestore Database**.
2. Click **Create database**.
3. Choose **Start in production mode**.
4. Select a location close to your users.
5. Click **Enable**.

> The application uses the Firebase Admin SDK from Vercel server functions. Admin SDK access bypasses Firestore Security Rules, so production rules can deny all direct client access.

### 3. Create a Least-Privilege Service Account

1. Create a dedicated service account in Google Cloud IAM for this application.
2. Grant it only the **Cloud Datastore User** role (`roles/datastore.user`), which provides Firestore data access without project administration.
3. Generate a key only if a keyless Vercel workload identity setup is unavailable or not configured.
4. Keep any downloaded key outside the repository and restrict its local file permissions.
5. Use these three fields from the account credentials:
   - `project_id`
   - `client_email`
   - `private_key`

> 🔒 **Never** paste these credentials into chat, Slack, email, or commit them to Git.

---

## Phase 2 — Configure Vercel Environment Variables

### 1. Add Variables to Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard).
2. Select your `bleach-generator` project.
3. Go to **Settings** → **Environment Variables**.
4. Add the following four variables:

| Variable | Value Source |
|----------|-------------|
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Dedicated service account email |
| `FIREBASE_PRIVATE_KEY` | Service account key, if using key-based credentials |
| `ADMIN_SECRET` | Long, randomly generated secret for administrative access |

5. Keep all credentials in encrypted server-side Vercel environment variables; never add a `VITE_` prefix.
6. Click **Save**.
7. Go to **Deployments** and click **Redeploy** on the latest deployment to pick up the variables.

### 2. Required: Admin Secret

The `GET /api/victims` endpoint fails closed unless a non-empty shared secret is configured for the deployment environment:

1. Generate a random string (e.g., `openssl rand -hex 32`).
2. Add the same secret to both production and preview environments:
   - `ADMIN_SECRET` = your random string
3. To access the victims endpoint, send the header:
   ```
   Authorization: Bearer YOUR_ADMIN_SECRET
   ```

---

## Phase 3 — Configure Local Development (Optional)

For local development, the Express server uses its local JSON store. Its consent and admin endpoints still require `ADMIN_SECRET`.

1. Copy `.env.example` to `.env.local`, set `ADMIN_SECRET` to a long random value, and fill Firebase values only if separately testing the serverless handlers.
2. Start `npm run server` and `npm run dev` in separate terminals. Vite proxies `/api` to the local Express server.

> 🔒 `.env.local` is ignored by Git. Firebase credentials are not needed by the local JSON-backed server.

---

## Phase 4 — Deploy to Vercel

1. Push your code to GitHub:
   ```bash
   git add .
   git commit -m "Migrate backend to Firebase Firestore"
   git push
   ```
2. Vercel auto-detects the push and redeploys.
3. Verify the deployment at your Vercel URL (e.g., `https://your-app.vercel.app`).

---

## Phase 5 — Verify Persistent Writes

### Test the Collect Endpoint

1. Open `https://your-app.vercel.app/` in your browser.
2. Check the **consent checkbox**.
3. Click **"Click this button to generate your Soul Reaper!"**.
4. You should see the "U ARe HACKED" screen with a **Record #**.
5. Use the admin page and enter the configured secret to browse stored records.

### Verify in Firebase Console

1. Go to Firebase Console → **Firestore Database** → **Data**.
2. You should see a `victims` collection with documents containing:
   - `ip` (anonymized)
   - `city`, `region`, `country`
   - `timezone`, `org`
   - `user_agent`, `referrer`, `platform`
   - `timestamp`

---

## Phase 6 — Verify Stats Endpoint

Visit:
```
https://your-app.vercel.app/api/stats
```

Expected response:
```json
{
  "success": true,
  "total": 5,
  "today": 3
}
```

This uses Firestore `count()` aggregation queries — no documents are downloaded.

---

## Phase 7 — Securing Administrative Access

### Current Protection

The `GET /api/victims` endpoint always requires an `Authorization: Bearer <ADMIN_SECRET>` header. If `ADMIN_SECRET` is missing or empty, the endpoint returns a configuration error and does not query Firestore. The admin page prompts for the secret and sends it only in the request header.

Collection requires a short-lived, server-signed consent cookie issued after the consent action. The public request header alone is not accepted.

Administrative records use Firestore cursor pagination with a stable timestamp/document-ID ordering.

### Recommended Production Hardening

For a production app, consider:

1. **Firestore Security Rules**: Restrict direct client access to Firestore. The Vercel serverless functions use the service account (admin SDK), bypassing client-side rules — but lock down the database so only your server can write.

   Example production Firestore rules:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /{document=**} {
         allow read, write: if false;
       }
     }
   }
   ```
   Then only your Vercel serverless functions (using the service account) can access the database.

2. **Vercel Password Protection**: Use Vercel's built-in password protection for preview deployments.

3. **Proper Authentication**: Replace the shared `ADMIN_SECRET` with a full auth system (e.g., NextAuth, Clerk, Firebase Auth) if you need user-level access control.

---

## Manual Actions Required (Summary)

| Step | Where | Action |
|------|-------|--------|
| 1 | Firebase / Google Cloud | Select or create a project, enable Firestore, configure least-privilege server credentials |
| 2 | Vercel | Add Firebase credentials and required `ADMIN_SECRET` to production and preview |
| 4 | Your terminal | Push code to GitHub; Vercel auto-deploys |
| 5 | Your browser | Test collect endpoint, verify data in Firestore Console |

---

## Files Changed in This Migration

### Created
- `api/firebase.js` — Centralized Firebase Admin initialization
- `.env.example` — Environment variable template
- `docs/FIREBASE-VERCEL-SETUP.md` — This document

### Modified
- `api/collect.js` — Firestore document creation, IP anonymization, signed consent validation
- `api/victims.js` — Firestore cursor pagination and fail-closed admin authentication
- `api/security.js` — Shared admin authentication and consent token helpers
- `api/consent.js` — Consent token issuance
- `api/stats.js` — Firestore count() aggregation queries
- `package.json` — Added `firebase-admin` dependency
- `.gitignore` — Excludes service account JSON and private key files
- `src/LandingPage.jsx` — Added consent checkbox UI
- `src/LandingPage.css` — Added consent box styling
- `src/App.jsx` — Requests a consent token before collection
- `src/AdminPage.jsx` — Prompts for the admin secret and browses cursor-paginated records

### Not Changed
- `src/SurveillancePage.jsx` — UI and data display unchanged
- `src/AdminPage.jsx` — UI unchanged (will need `Authorization` header added for production auth)
- `src/LocationMap.jsx` — Unchanged
- `server.js` — Local dev server (not used on Vercel)
- `vercel.json` — Routes unchanged
- `vite.config.js` — Unchanged
