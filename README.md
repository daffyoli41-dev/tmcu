# Trust Mark Credit Union web app — Next.js + Firebase

Corporate-style banking interface. Inspired by traditional bank information architecture; no Bank of America branding or assets are used.


## Technology
- Next.js App Router, React, TypeScript, Tailwind
- Firebase Authentication and Firestore
- Email OTP API (Express + Firebase Admin + Resend) in `otp-service/`
- Hosting intentionally separate from Firebase Hosting/App Hosting (deploy Next.js to Vercel or another Next-compatible host)

## Client Firebase setup
Firebase web config is provided in `.env.local` for project `bankaid-55b1a`. This config is public client config and is not an admin credential.
1. Firebase Console → Authentication → Sign-in method → enable Email/Password.
2. Authentication → Settings → authorized domains: add your local and deployed app domains.
3. Firestore Database → create database; deploy the included `firestore.rules`.
4. Confirm Firestore rules are not in test mode.

## Local frontend
```bash
npm install
npm run dev
```
Open http://localhost:3000.

Set `NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY` and `NEXT_PUBLIC_UPLOADCARE_CDN_BASE_URL` in `.env.local` to your Uploadcare project's public key and CDN base URL to enable profile picture uploads. The public key is intended for browser uploads; never put an Uploadcare secret key in frontend code. The full Uploadcare preview URL is saved in each user's Firestore profile.

## Email OTP backend
`otp-service/server.js` is an Express API that verifies Firebase ID tokens, creates short-lived hashed OTP challenges in Firestore, emails OTP via Resend, and verifies the challenge. It is designed to deploy separately (for example to Render).

1. Create a Resend account/API key and verify the sender domain/email address. SMTP is not used.
2. Deploy `otp-service` as a separate Node web service. Set the working directory to `otp-service` if deploying from this repo and start command `npm start`.
3. Configure the backend environment variables using `otp-service/.env.example`: `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `OTP_HASH_SECRET`, `RESEND_API_KEY`, `MAIL_FROM`, `ALLOWED_ORIGIN` (your frontend URL; comma-separated for multiple origins).
4. The Firebase service account JSON is privileged. Keep it in the backend's secret/environment manager only; never put it in the frontend `.env.local`, git, or browser code.
5. After deployment, set `NEXT_PUBLIC_OTP_API_BASE_URL` in the Next.js deployment environment to the OTP service's HTTPS URL. For local development, set it in `.env.local` to the backend's URL. Restart/redeploy the frontend after changing it.
6. Login flow: Firebase email/password → request email OTP → verify 6-digit OTP → refresh token → enter dashboard. OTP endpoint limits requests and attempts.

## Important limitations
- This is a prototype banking interface; it does not provide real banking, custody, or money movement.
- Firebase's public web config is not sufficient to deploy the privileged OTP API. The Firebase service account JSON and Resend API key must be supplied securely by the project owner.
- Do not store real banking balances as client-writable fields. Production financial services need a ledger, reconciliation, server-side transaction authorization, fraud controls, identity verification, audit, compliance/legal review and licensed banking/payment partners.

## Banking portal pages

The authenticated portal includes these routes:
- `/banking/dashboard` — overview and account balances
- `/banking/accounts` — masked account details
- `/banking/transactions` — transaction history
- `/banking/transfers` — email-OTP-confirmed transfer simulation that validates and records the recipient name, bank, ABA routing number, and account details; the debit appears in transaction history, but no external bank movement occurs
- `/banking/payments` — bill categories and payment simulation (no bill payment sent)
- `/banking/cards` — card controls (freeze is local UI state only)
- `/banking/statements` — statement list (downloads are not connected)
- `/banking/settings` — profile/security placeholders
- `/admin` — Firebase Auth sign-in and UID-allowlisted user/account administration

## Admin access

Open `/admin` and sign in with the Firebase Email/Password account whose UID is allowlisted in both `src/lib/firebase/admin-access.ts` and `firestore.rules`. The admin page signs in directly with Firebase Auth and does not use the email OTP service. Publish the Firestore rules after adding or changing the allowlisted UID. Balance changes require an audit reason; bulk transaction imports are limited to 200 rows and update transactions and account balances atomically.

All portal routes use the shared authenticated portal shell. These pages use illustrative data. No bank/payment processor is connected and there is no production ledger or real transfer/payment execution.

## Email OTP sign-in

The frontend is configured to call the existing OTP API at `https://backend-1eon.onrender.com`. After password sign-in, it requests a code using `/auth/send-otp`, verifies it using `/auth/verify-otp`, and shows a 60-second resend countdown to match the API cooldown. The countdown is a UI convenience; the backend remains authoritative for resend limits.

The OTP API health endpoint is `https://backend-1eon.onrender.com/health`. I could not independently verify it from this environment.
