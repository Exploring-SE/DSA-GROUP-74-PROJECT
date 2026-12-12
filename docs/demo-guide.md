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

Open [http://localhost:3000](http://localhost:3000) on the laptop. Keep this PowerShell window open. Stop the application with `Ctrl+C`. The application must remain running while the phone connects through the tunnel.

## Scan a ticket with a staff account on a phone

The phone cannot use `http://localhost:3000` to reach the laptop. On a phone, `localhost` points back to the phone itself. The phone therefore needs the laptop application's temporary HTTPS address.

1. Start the laptop application using the instructions above.
2. Open a second PowerShell window. Leave the first server window running.
3. Navigate to the folder containing `cloudflared-windows-amd64.exe`, for example:

   ```powershell
   cd 'C:\path\to\the\cloudflared-folder'
   ```

4. Start a Cloudflare Quick Tunnel that forwards to the laptop's local server:

   ```powershell
   .\cloudflared-windows-amd64.exe tunnel --url http://localhost:3000
   ```

5. Cloudflare prints a temporary HTTPS URL, usually ending in `trycloudflare.com`. Keep this tunnel PowerShell window open. The URL changes when the Quick Tunnel is stopped and started again.
6. Open that HTTPS URL on the phone. Do not type `localhost` on the phone.
7. Log in using the seeded staff account: email `staff@example.com` and the exact value used for `SEED_STAFF_PASSWORD`. If the account does not exist or the password is unknown, stop the server, set `SEED_STAFF_PASSWORD` in the laptop's server/seed PowerShell session, run `npm.cmd run seed`, and restart `npm.cmd start`.
8. Open the **Check-in** page from the staff navigation.
9. Choose the event, tap **Scan QR code**, grant camera permission, and point the phone's rear camera at the attendee's QR code. The local decoder fills the ticket-code field; it does not check anyone in automatically.
10. Review the selected event and decoded ticket code, then tap **Confirm check-in** manually.
11. A successful check-in displays the admission result. The same ticket must not be accepted a second time; a second attempt is rejected as a duplicate and shows the original check-in time.

The manual fallback is always available: on the attendee's **My tickets** page, use **Copy ticket code**, then paste the code into the staff page's **Ticket code** field and confirm manually. A keyboard-input scanner can also type into that field.

### Phone and tunnel troubleshooting

- **Camera permission denied:** allow camera access for the HTTPS site in the phone's browser settings, reload the page, and tap **Scan QR code** again. If permission is unavailable, use manual ticket-code entry.
- **No camera or camera unavailable:** close other camera apps, check that the browser is allowed to use the camera, and try again. Manual entry remains the fallback.
- **Camera works only on HTTPS:** use the Cloudflare HTTPS URL on the phone. Camera access is normally blocked on an ordinary non-secure remote HTTP address; `http://localhost` is treated specially only on the same device.
- **Tunnel cannot connect:** confirm the laptop server is open at `http://localhost:3000`, confirm the tunnel command targets exactly `http://localhost:3000`, and keep both PowerShell windows running. Restarting the Quick Tunnel creates a new URL.
- **The phone shows an old or unavailable page:** verify that you are using the current URL printed by the tunnel window and reload it after restarting the tunnel.

Do not use real payment details, real personal information, or production secrets for this demo. A Quick Tunnel exposes the application temporarily to the internet, so share its URL only with the people who need to test it and close the tunnel with `Ctrl+C` when finished.

## Run the demo flow

1. At `http://localhost:3000/login.html`, log in as the seeded `organizer@example.com`. Open Organizer dashboard. Create an event with a future date, add a tier, and click **Publish event**. Repeat with a different title for the wrong-event test.
2. Log out and sign up as an attendee. Open the published event, choose tickets, and confirm payment with mock token `tok_success`. The checkout moves no money.
3. Open **My tickets**. Show the QR code on the paid booking. The raw signed token is hidden; use **Copy ticket code** only if manual check-in is needed.
4. Log out and log in as `staff@example.com`. Open **Check-in**, choose the event, and click **Scan QR code**. Allow camera access and point the rear-facing camera at the attendee's QR code. The page uses the local `jsQR` decoder over camera frames; it does not depend on `BarcodeDetector`. The code is decoded into the token field, but staff must review the event and click **Confirm check-in** themselves.
5. If camera permission is denied, no camera is available, or scanning is inconvenient, use **Copy ticket code** on the attendee page, paste it into the ticket-code field, or use a keyboard-input scanner. Choose the other event and submit the token to show **wrong event**. Select the correct event, edit one token character, and submit to show **invalid**.
6. Submit the original token and show the large admission result panel with its timestamp. Submit it again to show **duplicate** with the original time. Use **Stop camera** to end an active preview. Open check-in while logged in as the attendee to show the staff-only screen. The test suite also verifies the HTTP 403.
7. For cancellation, pay for a separate booking, use its QR code or copy its code, and cancel it in **My tickets**. Its old token must be rejected by staff.
8. Run `node --test test/build9.test.js` to show the simultaneous scan test. Show the **Capstone tests** workflow under GitHub Actions once a branch push has actually triggered it.

Camera notes: camera access normally requires `https://` or `http://localhost`, and the staff member must grant permission. Chrome, Safari and Firefox versions with `getUserMedia()` and canvas support are intended targets, but device permissions, private browsing rules and older browser versions can still differ. The manual ticket-code field is the fallback when a camera is unavailable or blocked.

## Explain the design

- **HMAC and hashing.** `ticketToken.js` uses a secret and SHA-256 to authenticate a payload. Hashing produces a digest, while encryption is reversible with a key. Ticket JSON is encoded and readable, so it carries only the booking reference and issue time. Passwords use a separate hashing mechanism.
- **Constant-time comparison.** `timingSafeEqual` compares same-length signature buffers without stopping at the first mismatched byte. The verifier checks length first.
- **Atomic updates and races.** A race is two requests trying to use the same state. The SQLite update sets the existing `checked_in` state and timestamp as one operation. A later update sees that the row no longer qualifies.
- **Rate limiting.** Separate Maps count login and check-in requests per IP over a one-minute window. The API returns 429 and a retry delay when capacity is used.
- **Authorization and environment variables.** The bearer session identifies the actor. The server checks their role with `requireRole`. Environment variables keep distinct signing keys outside the browser and source.
- **Continuous integration.** GitHub Actions runs `npm test` on pushes and pull requests with test-only credentials.
- **AI review example.** The first draft verified token length only after buffering JSON. An oversized-body test got 400 instead of 413. The corrected parser counts bytes while reading, limits buffering, and returns the appropriate JSON response. The test now passes. See [AI log](ai-log.md).
