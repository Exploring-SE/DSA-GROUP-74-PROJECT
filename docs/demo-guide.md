# Build 9 demonstration

## Prepare a local demo

Use Node.js 22.13 or newer. No dependency installation is needed. From the ticketing repository in PowerShell:

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Put the two generated values in `.env` as `AUTH_TOKEN_SECRET` and `TICKET_TOKEN_SECRET`. Keep them different. Set private demo-only values for `SEED_ORGANIZER_PASSWORD` and `SEED_STAFF_PASSWORD`. Use a clean checkout for the demo or back up the existing SQLite file with the server stopped. The seed command updates the fixed seed accounts and inserts sample records. Application startup adds the check-in column to older databases.

```powershell
node --env-file=.env scripts/seed.js
node --env-file=.env src/server.js
npm.cmd test
```

## Run the demo

1. At `http://localhost:3000/login.html`, log in as the seeded `organizer@example.com`. Open Organizer dashboard. Create an event with a future date, add a tier, and click **Publish event**. Repeat with a different title for the wrong-event test.
2. Log out and sign up as an attendee. Open the published event, choose tickets, and confirm payment with mock token `tok_success`. The checkout moves no money.
3. Open **My tickets**. Copy the signed token from the paid booking. The current checkout lacks the course-provided `public/js/qr.js`, so display and scan the readable token workflow. QR image generation and QR scanning still require the course encoder.
4. Log out and log in as `staff@example.com`. Open **Check-in**. Choose the other event and submit the token to show **wrong event**. Select the correct event, edit one token character, and submit to show **invalid**.
5. Submit the original token and show the admission time. Submit it again to show **duplicate** with the original time. Open check-in while logged in as the attendee to show the staff-only screen. The test suite also verifies the HTTP 403.
6. For cancellation, pay for a separate booking, save its token, and cancel it in **My tickets**. Its old token must be rejected by staff.
7. Run `node --test test/build9.test.js` to show the simultaneous scan test. Show the **Capstone tests** workflow under GitHub Actions once a branch push has actually triggered it.

## Explain the design

- **HMAC and hashing.** `ticketToken.js` uses a secret and SHA-256 to authenticate a payload. Hashing produces a digest, while encryption is reversible with a key. Ticket JSON is encoded and readable, so it carries only the booking reference and issue time. Passwords use a separate hashing mechanism.
- **Constant-time comparison.** `timingSafeEqual` compares same-length signature buffers without stopping at the first mismatched byte. The verifier checks length first.
- **Atomic updates and races.** A race is two requests trying to use the same state. The SQLite update sets the existing `checked_in` state and timestamp as one operation. A later update sees that the row no longer qualifies.
- **Rate limiting.** Separate Maps count login and check-in requests per IP over a one-minute window. The API returns 429 and a retry delay when capacity is used.
- **Authorization and environment variables.** The bearer session identifies the actor. The server checks their role with `requireRole`. Environment variables keep distinct signing keys outside the browser and source.
- **Continuous integration.** GitHub Actions runs `npm test` on pushes and pull requests with test-only credentials.
- **AI review example.** The first draft verified token length only after buffering JSON. An oversized-body test got 400 instead of 413. The corrected parser counts bytes while reading, limits buffering, and returns the appropriate JSON response. The test now passes. See [AI log](ai-log.md).
