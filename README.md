# DSA-GROUP-74-PROJECT
Event Ticketing and Booking: Course Capstone

Organizers publish events. Attendees buy tickets. Staff check people in with QR codes.

You will build a full-stack ticketing platform over nine weekly Build sessions, using an AI coding tool as your partner. The app looks simple on the surface. It hides three hard problems, and solving them well is what this project is about.
The three hard problems

    Overselling. One ticket is left and fifty people press Buy at the same moment. Exactly one of them must get it.
    Refunds. When someone cancels, how much money goes back depends on how close the event is, and the seats must be released exactly once.
    Waitlists. When an event is sold out and a seat frees up, the person who has waited longest is offered it, for a limited time, and then it passes to the next person.

What you will build
Role 	What they can do
Organizer 	Create, edit and publish events and ticket tiers. See bookings for their own events only.
Attendee 	Browse and search events, book tickets, pay (mock payment), cancel and get a refund, join waitlists, see their own tickets.
Staff 	Scan tickets at the door. Nothing else.

The finished project has a website (HTML, CSS, JavaScript), a JavaScript API, and a database. Payments are simulated: no real money moves.
How the course works

Every Build session has four steps:

    Gap lesson. Your instructor teaches the things you have not been taught yet but need for this build.
    Prompt and build. You give your AI tool a clear description of the milestone and the rules, and let it write a first draft.
    Review. You read the code, run it, and decide what is wrong. You fix it, and you tell the AI why it was wrong.
    Ship. You commit on a branch named build-N, open a pull request into main, and merge it.

The AI writing the code is not the skill being graded. The skill is knowing what to ask for, and knowing whether what came back is correct.
The AI log

Keep a file called docs/ai-log.md. For every important prompt, write:

    what you asked,
    what came back,
    what was wrong with it (or "nothing"), and what you changed.

You will add at least one entry in every build. It counts toward your grade.
The nine Build classes

The capstone is built in nine Build classes, one milestone each. Every class follows the same four steps: a short gap lesson, prompt and build, review, ship. The full list of what each class delivers and when it is done is in docs/milestones.md.
Build 	Class 	You deliver 	New ideas taught first
1 	Domain core in the terminal 	Events, ticket tiers, bookings with a capacity rule, a first-in-first-out waitlist, fast lookup by reference 	Running Node, modules, Map, classes, errors, money as whole cents, Big O
2 	Search, sorting and the first tests 	Search, filter and sort events with your own merge sort, the backlog as user stories, the first automated tests 	node:test, pure functions, comparators, stability, user stories and acceptance criteria
3 	Architecture, state machine and server skeleton 	A layered design, the booking life cycle as a state machine, a web server with /health and static files 	HTTP requests and responses, status codes, routers, state machines, diagrams
4 	A working REST API (in memory) 	Create, publish, search, book, pay (mock) and cancel through an API 	async/await, dependency injection, repositories, REST design
5 	SQLite and the overselling fix 	Data in SQLite, and the last-ticket problem reproduced and then fixed 	SQL, atomic updates, constraints, parameterised queries, concurrency
6 	Frontend on mock data 	Browse, filter, view an event, choose tickets, check out with a countdown, mock card payment 	The DOM, forms, ES modules in the browser, accessibility basics
7 	Login, roles and a connected app 	Signup and login, three roles, private data, the website talking to the real API 	fetch, password hashing, tokens, authentication versus authorization
8 	Refunds, waitlist, expiry and a real test suite 	A refund policy, cancelling, waitlist offers with a time limit, unpaid bookings that expire, a debugging exercise 	A controllable clock in tests, boundary cases, testing concurrency, debugging method, scheduled jobs
9 	QR check-in, CI and security 	Signed QR tickets, staff check-in, forged and repeated scans rejected, security headers, rate limiting, tests on every push, a demo-ready project 	Signing versus encrypting, GitHub Actions, security headers, secrets

The three hard problems arrive where you would expect: overselling in Build 5, and refunds and waitlists in Build 8.

For every Build class, work on a branch named build-N (for example build-2), open a pull request into main, and merge it.
Stack

    Frontend: HTML, CSS, JavaScript (no framework)
    Backend: Node.js 22.13 or newer, JavaScript API
    Database: SQLite
    Tests: Node's built-in test runner
    No outside packages are needed. Check your Node version with node --version.

## Run the capstone on a laptop

Prerequisites:

- Node.js 22.13 or newer (`node --version`). npm is included with Node.js (`npm --version`).
- PowerShell, Command Prompt, or another terminal.
- A copy of this repository.

The application uses built-in Node.js modules and has no runtime package dependencies, but run the normal install step from the project folder so npm verifies the project setup:

```powershell
npm install
```

On Windows PowerShell, use `npm.cmd install` if the `npm.ps1` execution policy blocks `npm install`.

The required server variables are `AUTH_TOKEN_SECRET` and `TICKET_TOKEN_SECRET`. They must be different, non-empty signing secrets. The optional variables are `PORT` (defaults to `3000`), `LOGIN_RATE_LIMIT` (defaults to `10`), and `CHECKIN_RATE_LIMIT` (defaults to `120`). The seed script additionally accepts `SEED_ORGANIZER_PASSWORD` and `SEED_STAFF_PASSWORD`.

Generate each signing secret separately:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the two results somewhere private. The repository includes `.env.example` as a list of variable names, but the `start` and `seed` npm scripts do not load `.env` automatically. Set the values in the same PowerShell window before running those scripts:

```powershell
$env:AUTH_TOKEN_SECRET = 'paste-the-first-secret-here'
$env:TICKET_TOKEN_SECRET = 'paste-a-different-second-secret-here'
$env:SEED_ORGANIZER_PASSWORD = 'choose-a-private-demo-password'
$env:SEED_STAFF_PASSWORD = 'choose-a-private-staff-password'
```

For a demo database, seed the fixed demo accounts and sample event:

```powershell
npm.cmd run seed
```

The staff login created by this command is `staff@example.com`, with the password currently in `SEED_STAFF_PASSWORD`. The staff account is created only when that variable is set. If the fixed seed account already exists, supplying the variable updates that account's password; the script does not delete the database, reset other users, or clear existing bookings.

Start the application with the actual `package.json` script:

```powershell
npm.cmd start
```

Open [http://localhost:3000](http://localhost:3000) on the laptop. The server uses port 3000 by default and creates or migrates `data/ticketing.sqlite` as needed. Leave this terminal running while using the application. Stop it with `Ctrl+C`.

Run the complete test suite from another terminal with `npm.cmd test`.

For the phone camera workflow, use the [phone check-in instructions](docs/demo-guide.md#scan-a-ticket-with-a-staff-account-on-a-phone). `localhost` on the phone means the phone itself, not the laptop, so the phone must use the temporary HTTPS tunnel described there.

### Build 9

Paid bookings display their private HMAC-signed QR code in **My tickets** with a button for copying the code when manual check-in is needed. Staff can use the camera scanner or enter the decoded token on the staff check-in page. The scanner uses `getUserMedia()` plus a locally bundled `jsQR` decoder rather than `BarcodeDetector`, then asks staff to review and confirm the token. Only staff can submit tickets at `/checkin.html`. The selected event must match. SQLite records one admission and its timestamp even if two requests arrive together. Stale, forged and duplicate tickets are rejected.

Camera scanning requires a browser with camera access through `getUserMedia()` (normally `https://` or `http://localhost`), a camera permission grant, and a usable camera. The rear-facing camera is requested when the device supports that preference. The local decoder avoids a CDN or npm runtime dependency, but exact camera and permission behaviour still varies by browser version, device and deployment security context. Manual ticket-code entry remains available.

The API uses restrictive security headers and separate login and check-in limits. `PORT` defaults to 3000. `LOGIN_RATE_LIMIT` defaults to 10 attempts per minute and `CHECKIN_RATE_LIMIT` to 120. Limits apply per socket IP and per process. The database location follows the existing repository default. No staff event-assignment records exist in the current schema. The CI workflow runs the built-in test suite on pushes and pull requests.

See the [demo guide](docs/demo-guide.md) and [security checklist](docs/security-checklist.md).

### QR encoder

The course file was absent from the checkout, available course files, and Git history. The project vendors the unmodified standalone `qrcode.js` from QRCode.js 0.0.1 at commit `04f46c6a0708418cb7b96fc563eacae0fbf77674`. It loads locally as `public/js/qr.js`. Its SVG output works with the existing CSP and each ticket has a separate DOM scope for the encoder's internal SVG IDs. The browser needs no CDN or npm package. [Pinned upstream source](https://github.com/davidshimjs/qrcodejs/blob/04f46c6a0708418cb7b96fc563eacae0fbf77674/qrcode.js) · [MIT license](public/js/qr.LICENSE.txt)

The camera decoder is the standalone `jsQR` browser build, copied into `public/js/jsQR.js` and loaded locally. It is used only to read QR pixels; signed-token verification and admission remain server-side. Its Apache-2.0 notice is in [jsQR.LICENSE.txt](public/js/jsQR.LICENSE.txt), and the [upstream jsQR project](https://github.com/cozmo/jsQR) is documented for attribution. No npm package or CDN script is required.
