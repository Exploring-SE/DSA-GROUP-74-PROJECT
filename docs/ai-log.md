## Build 1 — Task 4: Inventory

**What I asked:** Implement the in-memory inventory for events, ticket tiers,
bookings, cancellations, booking reference lookup, and FIFO waitlists. Inspect
the available branches for the shared modules and keep changes limited to
`src/domain/inventory.js`.

**What came back:** The AI implemented all seven inventory functions. Its first
version included local replacements for the missing ID, error, and queue modules
so Task 4 could run on its own.

**What was wrong:** Those replacements duplicated responsibilities assigned to
my teammates. The inventory needed to use the shared modules once the branches
were brought together.

**What I changed:** I asked the AI to inspect the branches and replace the local
implementations with imports. It confirmed the ID and queue interfaces. The
`DomainError(code, message)` constructor and `.code` property still need
confirmation because `errors.js` was unavailable.

**How I checked it:** The syntax check passed. Isolated tests passed using the
actual ID and queue code from their branches and an in-memory error mock. The
tests covered booking limits, sold-out bookings leaving inventory unchanged,
cancellation, reference collisions, and FIFO waitlist order. Full integration
testing is pending until all three shared modules are available together.
# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 1

### Prompt 1: Build 1 prompt (docs/build-1.md)
- **What I asked:** Create a custom DomainError class that extends the standard JavaScript Error class and includes a machine-readable error code property (such as VALIDATION, NOT_FOUND, or SOLD_OUT).
- **What came back:** A JavaScript file (errors.js) that creates and exports DomainError based on the built-in Error. When a new error is created, it sets the error message, names it "DomainError", and saves the error code.
- **What was wrong (or "nothing"):** Nothing — errors.js works as expected.

### Prompt 2: Build 1 prompt (docs/build-1.md)
- **What I asked:** Write two functions, newId() and newReference(), using Node's built-in crypto module instead of Math.random() to securely generate unique IDs and short, readable booking codes.
- **What came back:** A JavaScript module (ids.js) importing randomUUID and randomInt from node:crypto. It implemented newId() to return a standard UUID, and newReference() to generate an 8-character code from a custom alphabet that omits easily confused characters (0, 1, I, and O).
- **What was wrong (or "nothing"):** ids.js met the requirements: cryptographic IDs, a short readable reference code, and no Math.random usage. 

### Prompt 3: Build 1 prompt (Task 3 – FIFO Linked-List Queue): 
- **What I asked:** Asked GitHub Copilot to implement src/domain/waitlistQueue.js as a FIFO queue using a linked list and private class fields. The implementation was required to provide O(1) enqueue, dequeue, peek and size operations without using Array.shift().
- **What came back:** Copilot generated the Queue class and its linked-list implementation.
- **What was wrong (or "nothing"):** Reviewed the implementation, particularly the head and tail updates, empty-queue handling and size tracking. [Document any actual issue discovered and the correction made. If none, state: No issues were found during review, and no corrections were necessary.]

### Prompt 5: Build 1 prompt (docs/build-1.md)
- **What I asked:**  Write a demo script (`scripts/demo.js`) that walks through a complete booking scenario: an event sells out, a new booking gets rejected, two people are added to the waitlist, an existing booking is cancelled, and the next person in line is identified.
- **What came back:**  A JavaScript script (`scripts/demo.js`) that simulates a "Summer Music Festival" with a capacity of 2 tickets. It sets up basic functions to book tickets, join a waitlist, and cancel a booking, then runs through the full story: Abdulquadri buys both tickets, Grace's booking is refused, Favour and Isaac join the waitlist, Abdulquadri cancels, and Favour is named as the next person in line.
- **What was wrong (or "nothing"):** After a booking was cancelled, the script only printed the name of the next person (`waitlist[0]`) without actually moving them off the waitlist. I fixed this by using `.shift()` to remove the first person from the queue when a spot opens up.

### Prompt 6: Build 1 prompt (Task 6 – Booking Lookup Performance Benchmark)
- **What I asked:** Asked the AI coding tool to implement `scripts/benchmark-lookup.js` to compare the performance of `Array.find()` and `Map.get()` using 100,000 sample bookings and 500 lookup operations.
- **What came back:** The AI generated a benchmark using the same booking records in an Array and a Map, with unique references created using `randomUUID()` and execution times measured using `performance` from `node:perf_hooks`.
- **What was wrong (or "nothing"):** Reviewed the sample data generation, lookup targets, timing logic and result validation. No issues were found, so no corrections were necessary.
- **Verification:** Ran the benchmark command and confirmed that both lookup methods returned the expected records. The results demonstrated the difference between O(n) array searching and expected O(1) Map lookup. PowerShell blocked the `npm` wrapper due to its execution policy, so the equivalent `npm.cmd run benchmark` command was used successfully.

## Build 2
### Build 2 prompt (docs/build-2.md)
- **What I asked:** Build event search, filtering, sorting, publishing, and tests for Build 2, following the prompt's rules for dates, money, errors, and avoiding input mutation.
- **What came back:** Added `sorting.js`, `eventSearch.js`, publishing and unpublishing in `inventory.js`, tests in `test/`, and an `npm test` script in `package.json`.
- **What was wrong (or "nothing"):** The first version could publish but not unpublish events, and it did not identify missing event details. I added `unpublishEvent`, required-field validation, and tests for all three S04 criteria. The organizer login and button-confirmation UI are outside this domain implementation.
- **Verification:** `npm.cmd test` passed all 23 tests. No other prompt rules were unclear.
## Build 3

### Prompt 1: Build 3 Task 1 (docs/architecture.md)
- **What I asked:** Create `docs/architecture.md` with exactly three Mermaid diagrams: a layered architecture showing routes, services, domain rules and repositories; a data model for users, events, ticket tiers and bookings; and the booking lifecycle with only the states and transitions allowed by Build 3.
- **What came back:** An architecture document containing the three requested diagrams, explanations for the responsibilities and boundaries of each layer, the project data relationships, and the pending, paid, cancelled, refunded and checked-in booking states.
- **What was wrong (or "nothing"):** The requested `docs/build-3.md` file was not present during the first review, so the document was checked against the prompt and available project files. After `docs/build-3.md` was added, the architecture was reviewed again and no corrections were necessary.

### Prompt 2: Build 3 Task 3 (src/http/router.js)
- **What I asked:** Implement a small independently testable ES module router using only Node.js built-ins, with method and path matching, dynamic `:param` values, consistent trailing-slash handling, safe parameter decoding, wrong-method protection and not-found handling. Add focused `node:test` tests.
- **What came back:** A `createRouter()` factory with `register()` and `dispatch()` methods. Routes are matched by normalized HTTP method and path, dynamic parameters are extracted and decoded, unmatched routes return `null`, and malformed encoded parameters are handled without throwing. Focused tests were added for matching, parameters, wrong methods, unknown routes and malformed encoding.
- **What was wrong (or "nothing"):** No implementation issues were found during review. The router tests passed, including the additional trailing-slash test.

### Prompt 3: Build 3 Task 4 (src/http/app.js)
- **What I asked:** Implement a small Node.js `node:http` server that uses the existing router for `GET /health`, returns JSON errors for unknown API paths and malformed JSON, serves safe static files from `public/`, blocks directory traversal, avoids exposing stack traces, and remains testable without automatically listening on a fixed port. Add real HTTP tests.
- **What came back:** An exported `createApp()` function that creates the HTTP server, registers `/health` through the existing router, parses JSON request bodies, returns consistent JSON errors, serves `public/index.html` and common content types, and verifies resolved and real paths remain inside `public/`. A minimal `public/index.html` fixture and real HTTP tests were added.
- **What was wrong (or "nothing"):** No implementation issues were found during review. All 11 router and server tests passed, including `/health`, API 404 handling, malformed JSON, static-file serving, traversal protection and the absence of stack traces in error responses.

### Prompt 4: Build 3 booking state machine (src/domain/bookingStateMachine.js)
- **What I asked:** Implement the Build 3 booking state machine using plain JavaScript ES modules and the existing `DomainError`. Define the five states and allowed transitions as data, export `canTransition` and `assertTransition`, reject invalid transitions with `INVALID_TRANSITION`, and add focused built-in tests.
- **What came back:** Added `src/domain/bookingStateMachine.js` with a frozen transition map and the two requested functions, plus `test/bookingStateMachine.test.js` covering allowed transitions, final states, invalid state names and same-state transitions.
- **What was wrong (or "nothing"):** The implementation matched the requested domain boundary. During review, final-state tests were tightened to check every defined destination rather than only a sample. The final-state assertions were expanded; production logic was unchanged. `node --test` passed 43 tests with 0 failures.

### Prompt 5: Integrate cancellation with the booking state machine
- **What I asked:** Make existing inventory cancellation respect Build 3 transition rules without changing booking creation or record structure. Import and reuse `assertTransition`, validate before changing status or restoring inventory, preserve the existing already-cancelled error, and test pending, refunded and checked-in cancellation.
- **What came back:** Updated `cancelBooking` to call `assertTransition(booking.status, 'cancelled')` before inventory mutation, and added inventory tests for valid and invalid cancellation paths.
- **What was wrong (or "nothing"):** The original cancellation implementation restored tickets before changing the status, so invalid terminal-state cancellations could incorrectly restore inventory. Validation was moved before tier lookup, inventory restoration and status mutation, with assertions that invalid cancellation leaves availability and status unchanged. `node --test` passed 47 tests with 0 failures.

### Prompt 6: Server configuration and startup
- **What I asked:** Complete Build 3 server configuration, guarded startup and the npm start script using only Node.js built-ins. Validate `PORT` with a default of 3000, reuse `createApp`, start only when executed directly, log the listening port, handle startup errors, preserve existing scripts, and add `start`.
- **What came back:** Added `getPort(environment)` with TCP port validation, exported `startServer()` using the existing HTTP application, added a direct-entry guard and startup error logging, updated `package.json`, and added isolated configuration and startup tests.
- **What was wrong (or "nothing"):** The existing application and `/health` endpoint were reused without changes. PowerShell blocked the `npm.ps1` wrapper because of execution policy, so `npm.cmd test` was used instead. No implementation correction was needed. `node --test` and `npm.cmd test` each passed 51 tests with 0 failures, and the package-script check confirmed `start` is `node src/server.js`.

### Prompt 7: Build 3 tests and verification
- **What I asked:** Verify the completed Build 3 state machine, cancellation integration and server startup work without modifying unrelated files. Run the built-in Node test suite and validate transitions, cancellation safeguards, port configuration, startup, `/health`, routing and existing domain behavior.
- **What came back:** The completed verification exercised booking transitions, cancellation safeguards, isolated port configuration, direct server startup through the existing app, `/health`, routing and prior domain behavior.
- **What was wrong (or "nothing"):** The first `npm test` attempt was blocked by PowerShell execution policy. I used `node --test` and `npm.cmd test` instead; both passed 51 tests with 0 failures. Static problem checks reported no errors in the new configuration, server and test files.

## Build 4

### Prompt 1: Complete the in-memory REST API
- **What I asked:** Read the Build 4 guidance, architecture, all existing source and tests, then add the event and booking services, integrate the existing repository and mock payment gateway into the HTTP app, add the documented API examples, real HTTP integration tests, and a Build 4 AI-log entry without adding dependencies or changing domain behavior.
- **What came back:** Added dependency-injected event and booking services, API routes for events, search, booking, payment and cancellation, asynchronous route handling, known-domain-error HTTP status mapping, PowerShell-friendly API examples, and integration tests using an ephemeral real server.
- **What was wrong (or "nothing"):** The first API integration run returned 500 for all new routes because the handlers read the router's wrapped request context as if it were the raw Node request. The initial tests also did not directly cover payment attempts for cancelled and already-paid bookings.
- **Corrections made after review:** Updated handlers to use the router's actual context shape, preserved query strings for search handling, and added coverage for cancelled and duplicate payment attempts. Booking ownership is kept in the booking service's private map because the existing repository/domain booking contract has no user-id field.
- **Verification:** The focused API suite passed 11 tests after the context correction. `npm.cmd test` then passed all 77 tests with 0 failures. No external dependencies were added, and the existing domain, repository, payment gateway, configuration and server files were not rewritten.

### Prompt 2: Build 4 services and API integration
- **What I asked:** Implement the remaining Build 4 event and booking services, integrate them with the existing in-memory repository, mock payment gateway, HTTP app and router, add PowerShell-friendly API examples, and create real HTTP integration tests without adding dependencies or changing unrelated domain behavior.
- **What came back:** Added dependency-injected event and booking services, routes for event management, public search, booking, payment and cancellation, asynchronous route handling, consistent error responses, API documentation, and integration tests for the required Build 4 scenarios.
- **What was wrong (or "nothing"):** The first API test run exposed that route handlers were reading the router's wrapped context incorrectly, causing new requests to return 500. The initial integration coverage also needed an explicit check for cancelled and already-paid payment attempts.
- **Corrections made after review:** Updated handlers to use the existing router context correctly, preserved query strings for search requests, and added the missing duplicate/cancelled payment test coverage. The final `npm.cmd test` run passed all 77 tests.

## Build 5

### Prompt 1: SQLite migration and overselling experiment
- **What I asked:** Replace the production in-memory repository with a persistent `node:sqlite` repository while preserving the Build 4 service and API interfaces. Add the schema, database connection, repeatable seed script, npm scripts, and a 50-request concurrent oversell demonstration without implementing the atomic fix.
- **What came back:** Added a persistent SQLite schema and connection module, a parameterized asynchronous repository compatible with the memory repository, seed and oversell scripts, production server wiring to SQLite, npm `seed` and `oversell` scripts, and focused SQLite repository tests.
- **What was wrong (or "nothing"):** `docs/build-5.md` was not present in the workspace during review, so the implementation was checked against the supplied Build 5 requirements and the existing source architecture. No implementation correction was required after review.
- **Verification:** `npm.cmd test` passed 79 tests with 0 failures. `npm.cmd run seed` completed successfully. `npm.cmd run oversell` produced 50 successful concurrent bookings from 50 attempts, with capacity 51, stored seats sold 51, logical seats sold 100, and `oversoldBy` 49.

### Prompt 2: Database-level overselling fix
- **What I asked:** Replace the SQLite repository's stale check-then-update reservation sequence with an atomic conditional `UPDATE`, use its changed-row count to raise the existing `SOLD_OUT` error when capacity is unavailable, prevent failed bookings from being created, add a 50-request concurrency regression test, rerun the oversell demo, and document the results.
- **What came back:** Updated `src/repositories/sqlite.js` to reserve seats with `sold = sold + ?` guarded by `sold + ? <= capacity`, followed by booking insertion in a transaction. Added `test/oversell.test.js` asserting one success, 49 `SOLD_OUT` failures, and no capacity overflow. Updated the demo to report successful and failed attempts after the fix.
- **What was wrong (or "nothing"):** The first corrected demo run exposed that the existing domain availability pre-check could reject concurrent attempts before the atomic SQL statement ran. The first post-fix demo also allowed `Promise.all` to reject before reporting the expected failed attempts.
- **Corrections made after review:** Kept domain validation for event, tier, quantity, and pricing rules while delegating current availability exclusively to the atomic SQL update. Wrapped each demo attempt with a result handler while retaining `Promise.all`, so all 50 outcomes are reported. The transaction rolls back the sold-count increment if booking insertion fails.
- **Verification:** `node --test test/oversell.test.js test/sqliteRepository.test.js` passed 3 tests with 0 failures during focused verification. The final `npm.cmd test` run passed 80 tests with 0 failures. Before the fix, `npm.cmd run oversell` produced 50 successes, 100 logical seats sold against capacity 51, and `oversoldBy: 49`. After the fix, it produced 1 success, 49 `SOLD_OUT` failures, 51 logical seats sold against capacity 51, and `oversoldBy: 0`.

### Prompt 3: Persist booking and organizer ownership
- **What I asked:** Remove the booking service's in-memory ownership map, persist authenticated booking owners and event organizers in SQLite, use `x-user-id` rather than body-supplied identities, preserve memory-repository compatibility and atomic reservation behavior, support legacy databases, and add ownership, restart, API, and regression tests.
- **What came back:** Updated event and booking services, HTTP event creation, both repositories, and the SQLite connection migration. SQLite now stores `bookings.user_id` and `events.organizer_id`, restores them after reopening, ensures organizer users exist with the organizer role, and compares persisted booking ownership during payment and cancellation.
- **What was wrong (or "nothing"):** The existing implementation stored booking ownership only in a service-local `Map`, discarded the event organizer identity, and did not pass the authenticated event identity into the service or repository.
- **Corrections made after review:** Removed the ownership `Map`, passed identities through the existing `x-user-id` route flow, added compatible ownership fields to the memory repository, added parameterized user creation and organizer-role checks, and added safe startup migration for missing legacy ownership columns. The atomic reservation SQL was retained unchanged in principle and remained covered by the concurrency test.
- **Verification:** Focused API and SQLite ownership tests passed 16 tests with 0 failures. The final `npm.cmd test` run passed 83 tests with 0 failures, including the atomic overselling test, memory repository tests, API integration tests, service-restart ownership checks, and legacy-column migration coverage.

## Build 6

### Prompt 1: Frontend on mock data
- **What I asked:** Build a polished vanilla HTML, CSS and browser-ES-module frontend on mock data with event discovery, search/filter/sort, event details, ticket selection, sold-out protection, checkout countdown, mock payment retry, accessible controls, safe DOM rendering, and no backend changes or external dependencies.
- **What came back:** Added the Afterglow discovery experience, event details and checkout screens, mock event data, a replaceable promise-based API module, reusable DOM/formatting helpers, responsive styling, image fallbacks, and mock success/decline payment flows.
- **What was wrong (or "nothing"):** The existing HTTP test still asserted the old placeholder `<h1>Event Ticketing</h1>` after the frontend was replaced. The first image implementation used CSS background images, which could not reliably trigger a load-error fallback.
- **Corrections made after review:** Updated the related test to assert the new Afterglow document title, changed event imagery to safe `<img>` elements with fallback styling, and verified that payment decline preserves the booking for retry.
- **Verification:** `node --check` passed for all five frontend modules. `npm.cmd test` passed all 83 tests with 0 failures. Browser verification against the real server confirmed the discovery page, city filtering (4 events to 1 Lagos event), event navigation, sold-out tier disabled state, visible countdown, declined payment retry, and successful confirmation with booking reference.

## Build 7

### Prompt: Authentication, authorization, persistent user ownership, and frontend integration
- **What I asked:** Preserve Build 1–6 behavior while adding scrypt password hashing, signed HS256 bearer tokens, attendee signup/login/me, trusted organizer/staff seeding, reusable HTTP guards, role and ownership enforcement, attendee booking lists, SQLite user credentials and safe migration, a fetch-based frontend with login, tickets and organizer pages, bearer-token API examples, focused security/ownership tests, and an honest verification report.
- **What came back:** Added password and token helpers, authentication service/routes/guards, user persistence in both repositories, SQLite `email` and `password_hash` migration support, organizer ownership checks in event services, attendee booking-list support, bearer-token API enforcement, a real fetch frontend client, session storage, login/tickets/organizer pages, updated seed/API documentation, and authentication/API tests.
- **What was wrong:** The first review run found two integration mistakes: the new `/api/auth/me` and `/api/bookings` handlers passed the router wrapper rather than the underlying Node request to the bearer guard, and the auth service passed `{ id, role }` directly to a token function that expects `{ userId, role }`. Existing Build 4 API tests also still sent `x-user-id`, and the old frontend tests still expected mock-data behavior.
- **Corrections made after review:** Corrected both router-context accesses, mapped the persisted user id to the token payload, converted protected API tests to signed bearer headers, and replaced the frontend API tests with isolated fetch-client fixtures for the Build 7 client. The SQLite atomic reservation SQL and existing domain contracts were left intact.
- **Actual tests and commands run:** `npm.cmd test` initially passed 89 of 89 tests before the additional API tests were added. The final `npm.cmd test` run passed 91 tests with 0 failures. `problems` reported no errors for `src/`, `public/`, or `test/`. A separate real HTTP smoke check successfully created an attendee through `/api/auth/signup`; no plaintext password was returned.
- **Final outcome:** Build 7 authentication, bearer authorization, ownership checks, user migration, frontend API integration, and focused tests are implemented. The complete browser workflow was manually exercised against an isolated real HTTP app using a trusted pre-provisioned organizer: organizer login, event/tier creation, publishing, attendee signup, discovery, booking, mock payment, and My Tickets all worked. The SQLite seed login still requires developer inspection with configured `AUTH_TOKEN_SECRET`, `SEED_ORGANIZER_PASSWORD`, and `SEED_STAFF_PASSWORD`; no commit or push was performed.

### Prompt: Build 7 navigation and form consistency
- **What I asked:** Improve the existing frontend navigation and form styling without changing backend behavior, authentication, authorization, API contracts or business logic. Ensure role-aware links, logout, home navigation, responsive forms, and remove the visible `#how-it-works` URL fragment.
- **What came back:** Added a shared navigation module that derives links from the existing session user, added navigation containers to the relevant pages, replaced homepage hash links with history-safe section scrolling, and introduced shared responsive form and input styling across authentication and organizer forms.
- **What was wrong (or "nothing"):** The existing homepage used anchor fragments, which exposed `#how-it-works` in the address bar. Navigation was also hard-coded separately across pages, and authentication/organizer forms did not share the same spacing and field treatment.
- **Corrections made after review:** Replaced the fragment navigation with `/` links handled by the shared navigation module, kept section scrolling without changing the URL, added role-specific My Tickets and Organizer Dashboard links plus logout, and applied shared form classes, focus states, spacing, and mobile layout rules. No backend or authentication implementation was changed.
- **Actual tests and commands run:** `npm.cmd test` passed 93 tests with 0 failures. `node --check` passed for all JavaScript files under `public/js` and `src`. `git diff --check` completed without whitespace errors; Git reported only normal line-ending warnings.
- **Final outcome:** The requested navigation and form consistency changes were implemented while preserving the existing Build 7 API and domain behavior. The visible homepage fragment issue is addressed by keeping the browser URL at `/` during section navigation.

### Prompt: Build 7 navigation and form final correction
- **What I asked:** Correct the reported navigation attribute typo, verify shared navigation across all five pages, make “How it works” work from every page, verify authentication-state navigation and logout, review all form controls and encoding, run the complete checks, and preserve backend behavior.
- **What came back:** The five current HTML files already contained separate `data-site-nav`, `aria-label="Main navigation"`, and `data-site-account` attributes, with the shared navigation script loaded on each page. The actual navigation gap was that a section link from a non-home page returned to `/` without scrolling.
- **What was wrong:** The cross-page section link did not carry its requested destination into the homepage. The terminal’s display of symbols such as em dashes and currency signs also looked suspicious, but byte/code-point inspection showed valid UTF-8 characters rather than corruption.
- **Corrections made after review:** Updated `public/js/navigation.js` so section links use a temporary encoded `section` query, the homepage scrolls to the requested section, and then replaces the URL with `/`. Added an immediate scroll fallback for reliable loading. No backend, authentication, API, database, booking, or payment logic was changed.
- **Actual tests and commands run:** `npm.cmd test` passed 93 tests with 0 failures. HTML checks confirmed all five pages contain the shared navigation and account attributes and load `/js/navigation.js`. `node --check` passed for all JavaScript files under `public/js` and `src`. `git diff --check` completed without whitespace errors, with only normal line-ending warnings. Browser checks covered homepage, event, login, tickets and organizer pages; logged-out, attendee and organizer navigation states; logout clearing the stored session; cross-page section navigation; and mobile form overflow checks.

## Build 8
### Prompt 1: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add `src/lib/clock.js` so tests can control the current time.
- **What came back:** A clock with `now()`, `setNow()`, and `advanceBy()`, plus a clock for real time.
- **What was wrong:** The default clock kept the time from when it started instead of checking the real time. So, I fixed the default clock to use `Date.now()`.

### Prompt 2: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add `src/domain/refundPolicy.js` to calculate refunds based on how many days remain before the event.
- **What came back:** A `calculateRefund()` function with the 7-day and 2-day refund tiers.
- **What was wrong:** Nothing 

### Prompt 3: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add paid-booking cancellation using the state machine, with a refund and one-time seat release.
- **What came back:** Paid cancellations now change the booking status, process a refund, and release the seats.
- **What was wrong:** The original paid status was lost after the booking changed status, and repeated cancellations needed clearer handling. I saved the paid status and made seats release only once. Repeated cancellations now return `ALREADY_CANCELLED`.

### Prompt 4: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add waitlist joining and timed seat offers for sold-out tiers.
- **What came back:** Added waitlist services and routes, seat holds, offer expiry, and passing expired offers to the next person.
- **What was wrong:** The waitlist state needed clear handling for repeat joins, sold-out tiers, and expired offers. I added `NOT_SOLD_OUT`, `ALREADY_ON_WAITLIST`, and `OFFER_EXPIRED`, and updated the offer tests.

### Prompt 5: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add a maintenance job that expires old pending bookings and offers their seats to the waitlist.
- **What came back:** A direct maintenance job, server interval, booking timestamps, and tests for pending and paid bookings.
- **What was wrong:** SQLite did not read the new booking timestamp consistently, so old pending bookings could lose their creation time after a restart. I included `created_at` in SQLite booking reads and added one-time seat release coverage.

### Prompt 6: Build 8 prompt (docs/build-8.md)
- **What I asked:** Update the website to show a refund before cancellation, offer waitlist joining, and show timed offers.
- **What came back:** Added a refund preview and confirmation on My Tickets, a Join waitlist button on sold-out tiers, and a live countdown with Accept button.
- **What was wrong:** Nothing - I added the offer API functions and simple confirmation cards in the tickets page.

### Prompt 7: Build 8 prompt (docs/build-8.md)
- **What I asked:** Add the remaining tests for refund boundaries, cancelling twice, waitlist order, offer expiry, and unpaid holds.
- **What came back:** Added clearer waitlist coverage for A, B, and C, plus accepting B's offer after A's offer expired.
- **What was wrong:** Nothing - the existing focused tests already covered the refund boundaries, repeated cancellation, and unpaid hold expiry.
- **Rules followed:** Money stays in whole cents, seats are released only once, and waitlist offers hold seats until accepted or expired.
- **Files changed:** `docs/ai-log.md`, `public/css/styles.css`, `public/js/api.js`, `public/js/pages/event.js`, `public/js/pages/tickets.js`, `public/tickets.html`, `src/db/connection.js`, `src/db/schema.sql`, `src/domain/inventory.js`, `src/domain/refundPolicy.js`, `src/http/app.js`, `src/jobs/maintenance.js`, `src/lib/clock.js`, `src/lib/mockPaymentGateway.js`, `src/repositories/memory.js`, `src/repositories/sqlite.js`, `src/server.js`, `src/services/bookingService.js`, `src/services/seatService.js`, `src/services/waitlistService.js`, `test/api.test.js`, `test/clock.test.js`, `test/maintenance.test.js`, `test/mockPaymentGateway.test.js`, `test/paidCancellation.test.js`, `test/refundPolicy.test.js`, and `test/waitlist.test.js`.
- **Rules I was unsure about:** None.



## Build 9

- **What I asked:** Add signed ticket tokens, staff-only atomic check-in, security headers, rate limiting, CI and demonstration tests.
- **What came back:** The first implementation checked token length inside the verifier, after the existing JSON reader had already buffered the request body. It protected the signature validator but still read an unnecessarily large body into memory.
- **What was wrong and what changed:** A new HTTP test sent an oversized check-in request and got 400 instead of the intended 413. The JSON reader in `src/http/app.js` now counts bytes while reading, stops buffering above 64 KiB, and returns `BODY_TOO_LARGE`. The test reproduced the first draft's failure and passed after the correction. Review size limits at the boundary before parsing, as well as validating the decoded field.

### Build 9 QR replacement

- **What I asked:** Locate the original course QR encoder or vendor standalone QRCode.js and verify the browser output.
- **What came back:** The course instructions referenced the path, but the checkout, Git history and available course files lacked the encoder. The approved fallback is the unchanged official source at commit `04f46c6a0708418cb7b96fc563eacae0fbf77674`, with its MIT license alongside it.
- **What review found:** The upstream canvas path probes a data URL and the SVG path reuses an internal ID. The integration uses the upstream SVG option in a separate shadow root per ticket. Chrome rendered two simultaneous paid tickets without CSP violations. An independent decoder matched each image to the exact token, and a decoded token passed the staff check-in API once.

### Build 9 QR display and camera check-in enhancement

- **What I asked:** Hide the raw signed token from the attendee ticket card while keeping the QR code and a manual copy option, then add native camera QR scanning to the staff check-in page without changing backend validation, authorization, rate limiting, or atomic admission behavior.
- **What came back:** The existing ticket page exposed the signed token in a permanent textarea, and the check-in page supported only paste or keyboard-input scanners. The implementation was updated to keep the token private in the page logic, add an accessible copy button, and use `BarcodeDetector` with a rear-camera preference and explicit start/stop controls.
- **What was corrected:** Camera support checks, permission and device errors, unsupported browsers, stream cleanup on cancel/success/page exit, and duplicate-start prevention were handled in the existing check-in page. A decoded value only fills the existing input; staff must still select/review the event and submit the existing check-in form. Manual entry remains available.
- **Verification:** Changed frontend JavaScript passed `node --check`; the complete `npm.cmd test` suite and `git diff --check` were run after the change. Browser camera hardware verification is environment-dependent and is reported separately rather than inferred from automated tests.

### Build 9 copy-button correction

- **What was wrong:** The first copy-button implementation depended only on `navigator.clipboard.writeText()`. In browsers or page contexts where Clipboard API access is unavailable or denied, attendees saw the failure message instead of getting a copy fallback.
- **Correction:** Added a temporary off-screen, `aria-hidden` textarea fallback using the browser's built-in copy command. It is removed immediately after the attempt and is never presented as ordinary ticket text. The failure message now explains the remaining QR and keyboard-scanner alternatives.
- **Verification:** Updated the Build 9 frontend contract test, reran `node --check`, the complete test suite, and `git diff --check`.

### Build 9 check-in experience correction

- **What was wrong:** The check-in form presented event selection, camera controls, and token entry as a loose list. Successful admissions were only written into a small status line, and browsers without `BarcodeDetector` immediately received an unsupported-browser message.
- **Correction:** Reworked the existing page into a two-step event-and-ticket workflow, added a prominent success/warning/error result panel with the admission time and a clear next-ticket action, and kept manual token entry as an explicit fallback. Vendored the official `jsQR` browser decoder locally under its Apache-2.0 notice and use it to decode video frames when native QR detection is missing. Camera tracks are still stopped on completion, cancellation, and page exit; backend token verification and staff authorization are unchanged.
- **Verification:** Added frontend contract coverage for the local decoder, canvas fallback, result panel, and next-ticket action. Browser hardware permission and camera behavior remain environment-dependent and were not claimed as automated verification.

### Build 9 cross-page experience pass

- **What was wrong:** The improved check-in flow sat beside older pages with looser grouping, quieter feedback, and layouts that could become cramped between desktop and mobile breakpoints.
- **Correction:** Applied the same step-based cards, page introductions, visible status treatments, responsive grids, mobile-friendly controls, and clearer auth, ticket, organizer, event, and discovery surfaces across the existing pages. The organizer actions now show success/error states and disable while requests are running. No API or business behavior changed.
- **Verification:** Added a frontend contract check for the shared page surfaces and responsive breakpoints, then reran syntax checks, the complete test suite, and `git diff --check`.

### Build 9 camera decoder correction

- **What was wrong:** The first camera implementation still selected the browser `BarcodeDetector` API when available. That made the decoding path inconsistent across Chrome, Safari and Firefox and left the project dependent on an API that is not broadly available.
- **Requirement review:** `README.md`, `docs/user-stories.md`, `docs/build-9.md`, `docs/demo-guide.md`, the QR encoder, frontend API, check-in page, ticket page, stylesheet and `package.json` all preserve the plain-JavaScript/no-npm-package rule. A suitable decoder was already vendored locally as `public/js/jsQR.js` with an Apache-2.0 notice, so no package, CDN or runtime network dependency was added.
- **Correction:** Removed `BarcodeDetector` from the check-in path. The existing page now uses an internal camera lifecycle module, `getUserMedia()` with an ideal rear-facing constraint, a live video preview, canvas frames and the local `jsQR` decoder. Detection only populates the existing token field; it stops all tracks and still requires the staff member to click **Confirm check-in**. Empty content, permission failures, missing cameras, unavailable devices, decoder errors, duplicate starts, stop actions and `pagehide` cleanup are handled explicitly. Server-side signed-token, staff-role, event, payment-state, duplicate, SQLite atomicity, rate-limit and security-header behaviour was left unchanged.
- **Verification:** Added direct tests for the bundled decoder's browser export and empty-frame rejection, camera constraints, duplicate-start prevention, token extraction, successful cleanup, empty-content handling and manual-stop cleanup. These tests do not claim that physical cameras work on every browser; Chrome, Safari and Firefox still require manual device testing.

## Build 8 completion and reliability audit

- **What was requested:** Audit the merged Build 1–9 implementation, integrate Build 8 waitlists through the SQLite-backed application, make waitlist offers and cancellation/refund flows safe under concurrency and recovery, add SQLite integration coverage, preserve the existing Afterglow frontend, and report the absent instructor debugging exercise honestly.
- **What the initial implementation got wrong:** Waitlist joins checked for duplicates before inserting, offer generation read the queue and reserved seats in separate operations, offer acceptance did not verify the conditional update before inserting a booking, and expiry could release the same held seats more than once. The live cancellation service also did not trigger the seat-offer path. Paid cancellation changed the booking to `cancelled` before refund success, leaving failed refunds unrecoverable and making process interruption unsafe.
- **What was corrected:** Added SQLite transactions, `BEGIN IMMEDIATE`, conditional updates, affected-row checks, a unique waitlist-entry index, an active-offer constraint, and safe cleanup of legacy duplicate records. Offer creation, expiry, and acceptance are now atomic. Added persisted refund state and timestamps, an idempotent mock-refund key, recoverable refund retries, atomic refund completion with seat release, expired-booking payment rejection, and waitlist handoff from cancellation and maintenance. Reused the existing booking, seat, waitlist, maintenance, repository, API, and frontend implementations; no duplicate service or route was introduced.
- **How it was verified:** The original suite passed 125 tests before the audit. The final suite passed 133 tests with 0 failures, including 8 temporary-SQLite integration tests for concurrent joins, offer generation, acceptance, expiry, refund recovery, simultaneous cancellation, maintenance, expired-payment rejection, and the SQLite-backed HTTP API path. Changed JavaScript files passed `node --check`; `git diff --check` was run. Browser workflows were not claimed as verified by this audit. `docs/debugging-exercise.md` is absent from the repository and no instructor exercise was fabricated; it remains an outstanding course deliverable.
