# Hospital Management System — JWT Authentication & Role-Based Access Control

A MERN application with three roles — **doctor**, **receptionist** and **patient** —
each with its own registration, login and dashboard. Passwords are hashed with
bcrypt, sessions are JWTs, every protected route is guarded on the server, and
patient sign-in has a second OTP step.

---

## Stack

| Layer | Used |
|---|---|
| Frontend | React 18, React Router 6, Axios, Vite |
| Backend | Node.js, Express 4 |
| Database | MongoDB with Mongoose 8 |
| Auth | bcryptjs, jsonwebtoken |
| Extras | express-rate-limit, dotenv, cors |

---

## Install and run

You need **Node 18+** and **MongoDB** running locally.

```bash
# 1. MongoDB
brew services start mongodb-community     # macOS
# or: mongod --dbpath ~/data/db

# 2. Backend
cd server
cp .env.example .env                      # then set JWT_SECRET
npm install
npm run seed                              # creates the four demo accounts
npm start                                 # http://localhost:5050

# 3. Frontend (second terminal)
cd client
npm install
npm run dev                               # http://localhost:5173
```

Open **http://localhost:5173**.

> **Port note:** macOS uses port 5000 for the AirPlay Receiver, so the API runs
> on **5050**. Change `PORT` in `server/.env` and `VITE_API_URL` in
> `client/.env` together if you need a different one.

### Demo accounts

| Role | Email | Password | Note |
|---|---|---|---|
| Doctor | `doctor@hospital.test` | `Doctor@123` | approved |
| Receptionist | `reception@hospital.test` | `Reception@123` | approved |
| Patient | `patient@hospital.test` | `Patient@123` | **OTP step** |
| Doctor | `pending.doctor@hospital.test` | `Doctor@123` | **not approved — cannot sign in** |

---

## Signup verification and login OTP

Every new account is created unverified and receives an OTP by phone. The user
enters it on the verification screen; only then can they sign in. The
registration challenge is separate from the optional login OTP challenge.
Doctor and receptionist accounts remain pending administrator approval after
their phone is verified. Existing demo accounts are already verified.

If a registration code expires, try signing in again with the same credentials
to request a fresh code.

Roles listed in `OTP_ROLES` (default `patient`) need a 6-digit code after their
password:

1. `POST /auth/login` checks the password and returns `{ otpRequired, challengeId }` — **no token yet**.
2. The code is delivered to the account's phone through MSG91. It is never printed or returned by the API.
3. `POST /auth/verify-otp` with the challenge id and the code returns the JWT.

The MSG91 Flow code is hashed before storage; Widget challenges store the
provider request ID. Challenges expire after `OTP_TTL_MINUTES`, allow
`OTP_MAX_ATTEMPTS` guesses, and cannot be replayed once used.

To put another role behind OTP, edit `server/.env`:

```
OTP_ROLES=patient,receptionist
```

### OTP delivery — MSG91 phone only

Authentication OTPs are sent only to the user's registered phone through
MSG91. Email, console, Twilio, and development-code fallbacks are disabled.
Registration requires a phone number. Set `SMS_MODE=msg91-widget` to use the
configured MSG91 OTP Widget, or `SMS_MODE=msg91` for a configured MSG91 Flow.
If MSG91 refuses or cannot deliver a code, the API reports the error rather
than creating a local or email OTP.

Transactional SMS in India may require a live MSG91 account and approved DLT
registration. Widget settings must allow mobile OTP requests.

### Checking a provider without logging in

```bash
cd server
npm run smstest -- 9876543210
```

It prints the mode, the normalised number, the exact request body, and the
provider's own reply. Use it before blaming the login flow — most "the OTP
never arrived" problems are a config typo that this surfaces in one line.

### MSG91

MSG91 is an Indian provider, so it reaches Indian numbers reliably where a
Twilio trial can be patchy. Two things must both be true before a single
message is delivered:

1. **The account is LIVE, not DEMO.** A new MSG91 account is in demo until
   KYC is complete. A demo account *accepts* the API call and delivers
   nothing — which looks exactly like a working integration.
2. **DLT registration is approved** — entity, sender id (header) and the
   message template. This is a TRAI requirement on every Indian sender, not
   an MSG91 rule, and approval takes days.

Until both hold, MSG91 delivery fails explicitly; the app does not fall back
to email or a development code.

```
SMS_MODE=msg91
MSG91_AUTHKEY=your-authentication-key
MSG91_FLOW_ID=your-flow-or-template-id
MSG91_SENDER_ID=APOLLO
MSG91_VAR_CODE=VAR1
```

`MSG91_VAR_CODE` is the trap. The variable name must match the one in your
flow **exactly, including case** — if the flow calls it `otp` and you leave
this as `VAR1`, MSG91 accepts the request and sends a message with an empty
code. `npm run smstest` prints the body so you can compare it against the
flow in the dashboard.

The app posts to `https://control.msg91.com/api/v5/flow/` with the key in an
`authkey` header, and sends `flow_id` and `template_id` with the same value
because MSG91's docs and dashboard disagree about which name to use.

With MSG91 Flow, the app generates the code with `crypto.randomInt`, hashes
it with bcrypt before storage, and applies expiry and attempt limits locally.
MSG91 Widget challenges instead delegate code generation and verification to
MSG91.

#### MSG91 OTP Widget

The OTP Widget is a separate integration from MSG91 Flow. To use it, set
`SMS_MODE=msg91-widget` in `server/.env`. Add `MSG91_WIDGET_ID` and
`MSG91_TOKEN_AUTH` there, or keep the existing `WIDGET_ID` and `TOKEN_AUTH`
in the repository-root `.env` (the server imports only those two Widget
settings). The AuthKey and Flow ID are not substitutes for these values.

The backend asks the Widget to send the code and verifies it against the
Widget request ID. The Widget owns code generation and expiry;
`OTP_TTL_MINUTES` should match its expiry. Enable mobile OTP requests in the
Widget settings and disable invisible OTP. A phone number is required; there
is no email or development-code fallback.

`npm run smstest -- 9876543210` sends a real test OTP to that number when
`SMS_MODE=msg91-widget`; only run it when you intend to send a message.

The account's `phone` field is used as the destination and is normalised to
E.164 (`9876543210` → `+919876543210`), with the country from
`SMS_DEFAULT_COUNTRY`.

---

## Resetting the database

```bash
cd server
npm run reset            # delete every user and OTP
npm run reset -- --seed  # delete, then recreate the demo accounts
```

---

## Approving staff — requirement 14

Doctors and receptionists register with `status: "pending"` and **cannot sign in**
until approved. Approval is a command-line script, not an HTTP endpoint, so the
power to approve needs shell access to the server:

```bash
cd server
npm run approve -- --list                      # who is waiting
npm run approve -- new.doctor@hospital.test    # approve
npm run approve -- --reject someone@x.test     # reject
```

---

## API

Base URL `http://localhost:5050/api`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | — | Is the server up |
| POST | `/auth/register` | — | Create an account |
| POST | `/auth/login` | — | Password check → token, or OTP challenge |
| POST | `/auth/verify-otp` | — | Code → token |
| GET | `/auth/me` | token | Who the token belongs to |
| POST | `/auth/logout` | token | Client discards the token |
| GET | `/dashboard/doctor` | doctor | Doctor data |
| GET | `/dashboard/receptionist` | receptionist | Desk data |
| GET | `/dashboard/patient` | patient | Patient data |
| GET | `/dashboard/staff-directory` | doctor **or** receptionist | Shared route |

Every error comes back in the same shape:

```json
{ "error": { "message": "Invalid email or password.", "code": "INVALID_CREDENTIALS" } }
```

| Code | Status | Means |
|---|---|---|
| `INVALID_CREDENTIALS` | 401 | Wrong email **or** password (deliberately the same message) |
| `ACCOUNT_PENDING` | 403 | Staff account not yet approved |
| `ROLE_MISMATCH` | 403 | Signed in through the wrong role's form |
| `EMAIL_TAKEN` | 409 | Duplicate registration |
| `NO_TOKEN` / `TOKEN_INVALID` | 401 | Missing or tampered token |
| `TOKEN_EXPIRED` | 401 | Session ran out |
| `WRONG_ROLE` | 403 | Valid token, wrong role for this route |
| `OTP_WRONG` / `OTP_EXPIRED` / `OTP_USED` / `OTP_LOCKED` | 401 | OTP problems |

---

## Postman

Import `postman/HospitalMS.postman_collection.json` — 22 requests in 6 folders.
Login and verify-otp save the token into a collection variable automatically,
so the protected requests work straight after.

Run folders in order: **01 Register → 02 Login → 03 OTP → 04 Protected → 05 Logout**.

---

## Screenshots

In `docs/screenshots/`:

| File | Shows |
|---|---|
| `01-landing-page.jpg` | Hospital landing page |
| `02-role-selection.jpg` | Role selection |
| `03-FAIL-invalid-credentials.jpg` | **Unsuccessful** — wrong password |
| `04-FAIL-account-pending-approval.jpg` | **Unsuccessful** — unapproved doctor |
| `05-otp-challenge-issued.jpg` | OTP step, no token yet |
| `06-OK-patient-dashboard-after-otp.jpg` | **Successful** — patient after OTP |
| `07-OK-doctor-dashboard.jpg` | **Successful** — doctor dashboard |
| `08-FAIL-wrong-role-blocked.jpg` | Doctor blocked from the receptionist page |

---

## Project layout

```
server/
  server.js                   entry point
  src/
    app.js                    express app, middleware order
    config/db.js              mongoose connection + index building
    models/User.js            one collection, role field, bcrypt helpers
    models/Otp.js             hashed codes with a TTL index
    middleware/auth.js        authenticate() and authorize()  <- requirements 7, 8
    middleware/errorHandler.js one error shape for everything  <- requirement 13
    controllers/authController.js
    controllers/dashboardController.js
    routes/authRoutes.js      + rate limiting
    routes/dashboardRoutes.js the RBAC map, 5 lines
    utils/token.js            sign / verify
    utils/otp.js              generate, deliver, consume
    scripts/seed.js           demo accounts
    scripts/approve.js        the "trusted administrative process"
client/
  src/
    api/client.js             axios + token interceptors
    context/AuthContext.jsx   who is signed in
    components/ProtectedRoute.jsx  <- requirement 10
    pages/                    Landing, RoleSelect, Login, Signup, VerifyOtp, Dashboards
    App.jsx                   the route table
```

---

## Security notes — what this does and does not do

**Does:** bcrypt at cost 12; JWTs signed with a secret from `.env`; the role
re-checked against the database on every request, so changing a role or
suspending an account takes effect immediately rather than when the token
expires; identical messages for unknown-email and wrong-password so the login
cannot be used to discover registered addresses; rate limiting on auth routes;
hashed, expiring, single-use OTPs; staff accounts inactive until approved from
a shell.

**Does not:** the token is kept in `localStorage`, which is readable by any XSS
on the page — an httpOnly cookie with a refresh token is the better production
answer; there is no token revocation list, so logout only discards the client's
copy; OTP delivery is console-only until an email or SMS provider is wired into
`utils/otp.js`; HTTPS is assumed to be handled by whatever sits in front.

## CI/CD Automation
Deployment is automated using GitHub Actions to AWS EC2.
