# Stand-up walkthrough

Your lead asked for four things. This is ordered to match, so you can read down
it while you talk. **Read the files as you go** — the point is to be able to
answer a follow-up question, not to recite this.

---

## 1 · What I implemented

Three roles, each with signup, login and a dashboard only they can open.
Passwords hashed with bcrypt, sessions carried as JWTs, every protected route
checked on the server, and a second OTP step on patient login.

| # | Requirement | Where it lives |
|---|---|---|
| 1 | Landing + role selection | `client/src/pages/Landing.jsx`, `RoleSelect.jsx` |
| 2 | Separate login/signup per role | `Login.jsx`, `Signup.jsx` — the role comes from the URL `/login/:role` |
| 3 | Store users in MongoDB | `server/src/models/User.js` |
| 4 | Hash with bcrypt | `User.hashPassword()`, cost 12 |
| 5 | Validate credentials | `authController.login()` |
| 6 | Generate JWT | `utils/token.js → signToken()` |
| 7 | JWT middleware | `middleware/auth.js → authenticate()` |
| 8 | Role middleware | `middleware/auth.js → authorize(...roles)` |
| 9 | Redirect to own dashboard | `Login.jsx` → `navigate('/' + role)` |
| 10 | Protected routes in React | `components/ProtectedRoute.jsx` |
| 11 | Block other roles | `authorize()` on the server **and** `ProtectedRoute` on the client |
| 12 | Logout | `AuthContext.logout()` |
| 13 | Error handling | `middleware/errorHandler.js` |
| 14 | Staff pending until approved | `status` field + `scripts/approve.js` |
| — | OTP | `utils/otp.js`, `verify-otp` route, `VerifyOtp.jsx` |

---

## 2 · How I implemented it

### bcrypt — why hashing is not encryption

Encryption can be reversed; hashing cannot. We never need the original
password, only to answer "is this the same password?" — so we store a hash and
compare hashes.

```js
userSchema.statics.hashPassword = (plain) => bcrypt.hash(plain, 12);
```

**12 is the cost factor.** Each step doubles the work: cost 12 is 2^12 = 4096
rounds, roughly a quarter of a second. Slow is the *point* — a stolen database
becomes impractical to brute force. bcrypt also salts every hash, so two users
with the same password store completely different strings.

### JWT — what is actually in the token

Three base64url parts: `header.payload.signature`.

```js
jwt.sign({ sub: user._id, role: user.role, name: user.name },
         process.env.JWT_SECRET, { expiresIn: '1h' });
```

**The payload is encoded, not encrypted.** Anyone can paste the token into
jwt.io and read it — so nothing secret goes in. What protects it is the
signature: change one character of the payload and the signature stops matching
the secret, and `jwt.verify` throws.

> If asked "why not just a session id?" — a JWT needs no server-side lookup to
> know who you are, which is why it suits an API. The cost is that you cannot
> cancel one; see the logout question below.

### authenticate vs authorize

This is the distinction worth being able to say cleanly:

* **authenticate** — *who are you?* Is this token real and unexpired?
* **authorize** — *are you allowed?* Does your role match this route?

```js
router.get('/doctor', authorize('doctor'), doctorDashboard);
```

Read it as a sentence: authenticate (applied with `router.use` above), then
allow only doctors, then run the handler. A receptionist's token stops at
`authorize` with a 403 and never reaches the controller.

**One detail worth volunteering:** `authenticate` re-reads the user from
MongoDB on every request instead of trusting the role inside the token. Without
that, a doctor suspended one minute ago would keep working until their token
expired an hour later.

### OTP delivery

`utils/mailer.js` has one job — get the code to the user — behind one function,
`sendOtpEmail()`. `MAIL_MODE` picks the transport, so switching from a console
print to a real SMTP server changes no other file. The send is wrapped in
try/catch and the code is always printed as well, because a mail outage must
never stop someone signing in.

For the demo, `MAIL_MODE=ethereal` really sends the message to a disposable
mailbox and returns a link to open it — worth showing, because it proves the
email path works rather than just the console print.

### The OTP flow

Login becomes two steps for roles in `OTP_ROLES`:

1. `POST /auth/login` — password correct → generate a 6-digit code with
   `crypto.randomInt` (not `Math.random`, which is predictable), hash it, store
   it with a 5-minute expiry, return `{ otpRequired, challengeId }` — **no token**.
2. `POST /auth/verify-otp` — code matches → **now** issue the JWT.

Four things protect it: the code is hashed in the database, it expires via a
MongoDB TTL index, wrong guesses are counted and capped at 5, and
`consumedAt` is set on success so the same code cannot be replayed.

### Protected routes in React

```jsx
<Route path="/doctor" element={
  <ProtectedRoute allow={['doctor']}><DoctorDashboard /></ProtectedRoute>} />
```

**Say this out loud before anyone asks:** this is convenience, not security.
Anyone can edit React state in devtools. The real enforcement is `authorize()`
on the server. `ProtectedRoute` just stops an honest user seeing a page that
would 403 anyway.

---

## 3 · Errors and challenges

These are real, from building it. Use them — "what went wrong" is the question
people are least prepared for.

**Port 5000 was already taken.** `EADDRINUSE` on startup. `lsof -i :5000`
showed `ControlCenter` — macOS runs the AirPlay Receiver there. Moved the API
to 5050 and updated `VITE_API_URL` to match. The lesson: read the error, find
the actual holder, don't just try another port blindly.

**npm blocked a package's install script.** npm 11 refuses postinstall scripts
by default. Vite depends on esbuild, which uses its postinstall to fetch the
right platform binary, so Vite could not start. Fixed with
`npm install-scripts approve esbuild`. Worth knowing *why* npm does this —
install scripts are a supply-chain attack route.

**Homebrew refused the MongoDB formula.** "Refusing to load formula from
untrusted tap." Checked the tap's git remote first (`github.com/mongodb/homebrew-brew`
— MongoDB's own), then `brew trust mongodb/brew`.

**`unique: true` is an index, not a validation.** Two simultaneous signups can
both pass a "does this email exist?" check, but only one can win the unique
index. So the duplicate is caught from the database error (`err.code === 11000`)
and turned into a 409 in `errorHandler.js`, rather than trusting a prior lookup.

**Same message for wrong-password and unknown-email.** Different messages would
let anyone discover which addresses are registered, one guess at a time. Both
return `Invalid email or password.`

---

## 4 · Pending work

* OTP email is working through nodemailer with three interchangeable modes
  (`console`, `ethereal`, `smtp`) in `utils/mailer.js`. SMS would be the same
  shape — one more branch in `getTransport()`.
* The token is in `localStorage`, which XSS can read. The production answer is
  an httpOnly refresh-token cookie with a short-lived access token.
* No token revocation list, so logout only discards the client's copy. A valid
  token stays valid until it expires.
* Approval is a CLI script; a proper admin role with an audit log would be next.
* No automated test suite — the API was checked with a shell script
  (24 cases) and the Postman collection.

---

## Likely questions

**"Why store the role in the token if you re-check the database anyway?"**
The token's role makes the common case fast and lets `authorize` work without a
second lookup; the database check is the safety net for changes mid-session. If
they disagree I reject the token and make the user sign in again.

**"Can you invalidate a JWT?"** Not directly — that is the trade-off for being
stateless. Options are short expiry plus refresh tokens, or a revocation list,
which reintroduces the server-side state JWTs were avoiding.

**"Why bcrypt and not SHA-256?"** SHA-256 is built to be *fast*, which is
exactly wrong for passwords — a GPU does billions a second. bcrypt is
deliberately slow and salted.

**"What stops someone calling your API directly with Postman?"** Nothing stops
them calling it — that is why the checks are on the server. Without a valid
token they get 401; with the wrong role, 403. Try it in the collection.

**"Where does the 403 actually happen?"** `middleware/auth.js`, in the
`authorize` closure, before the controller runs.

---

## Demo order

1. Landing → role selection.
2. Doctor sign-in → doctor dashboard.
3. In the URL bar, try `/receptionist` → bounced back with a reason.
4. Sign out → sign in as `pending.doctor@hospital.test` → "awaiting approval".
5. Approve it: `npm run approve -- pending.doctor@hospital.test` → sign in works.
6. Patient sign-in → **OTP screen**, show the code in the backend terminal →
   enter a wrong code first → then the right one → patient dashboard.
7. Postman: `04 Protected routes` with a patient token → 403 on `/dashboard/doctor`.
