# Build 9 demonstration

## Run the application on the laptop

Use Node.js 22.13 or newer. npm is included with Node.js. From the project folder in PowerShell:

```powershell
npm install
```

This project has no runtime npm dependencies, but installing verifies the local npm setup. If PowerShell blocks `npm.ps1`, use `npm.cmd install`.

The server requires two different secrets:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run that command twice. Set the first output as `AUTH_TOKEN_SECRET` and the second as `TICKET_TOKEN_SECRET`. Set a private password for the seeded staff account, and optionally one for the seeded organizer account, in the same PowerShell window:

```powershell
$env:AUTH_TOKEN_SECRET = 'paste-the-first-secret-here'
$env:TICKET_TOKEN_SECRET = 'paste-a-different-second-secret-here'
$env:SEED_STAFF_PASSWORD = 'choose-a-private-staff-password'
$env:SEED_ORGANIZER_PASSWORD = 'choose-a-private-organizer-password'
```

The names and optional defaults are listed in `.env.example`. The npm scripts do not automatically read a `.env` file, so these variables must be set in the terminal session that runs the seed and server commands. Do not put real production secrets or real user passwords in the repository.

If you are using a disposable demo database, run the actual seed script through its package script:

```powershell
npm.cmd run seed
```

Run seeding with the server stopped. The script inserts the sample event and the fixed accounts. `staff@example.com` is created only when `SEED_STAFF_PASSWORD` is supplied; that variable is the staff password. Re-running the script with a password updates the fixed seed account's password, but it does not reset other accounts, delete bookings, or clear the database.

Start the application with the actual package script:

```powershell
npm.cmd start
```

Open [http://localhost:3000](http://localhost:3000) on the laptop. Keep this PowerShell window open while using the application. Stop the application with `Ctrl+C`.

The laptop application and browser must remain open while you use the local demo.

## Run the demo flow

1. At `http://localhost:3000/login.html`, log in as the seeded `organizer@example.com` using the value set for `SEED_ORGANIZER_PASSWORD`. Open Organizer dashboard. Create an event with a future date, add a tier, and click **Publish event**. Repeat with a different title for the wrong-event test.
2. Log out and sign up as an attendee. Open the published event, choose tickets, and confirm payment with mock token `tok_success`. The checkout moves no money.
3. Open **My tickets**. Show the QR code on the paid booking. The raw signed token is hidden; use **Copy ticket code** only if manual check-in is needed.
4. Log out and log in as `staff@example.com` using the value set for `SEED_STAFF_PASSWORD`. Open **Check-in**, choose the event, and click **Scan QR code**. Allow camera access and point the laptop's camera at the attendee's QR code. The page uses the local `jsQR` decoder over camera frames; it does not depend on `BarcodeDetector`. The code is decoded into the token field, but staff must review the event and click **Confirm check-in** themselves.
5. If camera permission is denied, no camera is available, or scanning is inconvenient, use **Copy ticket code** on the attendee page, paste it into the ticket-code field, or use a keyboard-input scanner. Choose the other event and submit the token to show **wrong event**. Select the correct event, edit one token character, and submit to show **invalid**.
6. Submit the original token and show the large admission result panel with its timestamp. Submit it again to show **duplicate** with the original time. Use **Stop camera** to end an active preview. Open check-in while logged in as the attendee to show the staff-only screen. The test suite also verifies the HTTP 403.
7. For cancellation, pay for a separate booking, use its QR code or copy its code, and cancel it in **My tickets**. Its old token must be rejected by staff.
8. Run `node --test test/build9.test.js` to show the simultaneous scan test. Show the **Capstone tests** workflow under GitHub Actions once a branch push has actually triggered it.

Camera notes: camera access on the laptop normally works from `http://localhost`, and the staff member must grant permission. Chrome, Safari and Firefox versions with `getUserMedia()` and canvas support are intended targets, but camera permissions, private browsing rules and older browser versions can still differ. The manual ticket-code field is the fallback when a camera is unavailable or blocked.

## Explain the design

- **HMAC and hashing.** `ticketToken.js` uses a secret and SHA-256 to authenticate a payload. Hashing produces a digest, while encryption is reversible with a key. Ticket JSON is encoded and readable, so it carries only the booking reference and issue time. Passwords use a separate hashing mechanism.
- **Constant-time comparison.** `timingSafeEqual` compares same-length signature buffers without stopping at the first mismatched byte. The verifier checks length first.
- **Atomic updates and races.** A race is two requests trying to use the same state. The SQLite update sets the existing `checked_in` state and timestamp as one operation. A later update sees that the row no longer qualifies.
- **Rate limiting.** Separate Maps count login and check-in requests per IP over a one-minute window. The API returns 429 and a retry delay when capacity is used.
- **Authorization and environment variables.** The bearer session identifies the actor. The server checks their role with `requireRole`. Environment variables keep distinct signing keys outside the browser and source.
- **Continuous integration.** GitHub Actions runs `npm test` on pushes and pull requests with test-only credentials.
- **AI review example.** The first draft verified token length only after buffering JSON. An oversized-body test got 400 instead of 413. The corrected parser counts bytes while reading, limits buffering, and returns the appropriate JSON response. The test now passes. See [AI log](ai-log.md).
