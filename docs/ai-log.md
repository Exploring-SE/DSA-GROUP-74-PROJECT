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
- **AI tool used:** Codex.
- **Task or objective:** Implement the Build 3 booking state machine using plain JavaScript ES modules and the existing `DomainError`.
- **Summary of the prompt given:** Define the five booking states and allowed transitions as data; export `canTransition` and `assertTransition`; reject invalid, same-state and final-state transitions with `INVALID_TRANSITION`; add focused built-in tests without changing inventory or adding dependencies.
- **Summary of AI-generated output:** Added `src/domain/bookingStateMachine.js` with a frozen transition map and the two requested functions, plus `test/bookingStateMachine.test.js` covering allowed transitions, final states, invalid state names and same-state transitions.
- **Human review findings:** The implementation matched the requested domain boundary. During review, final-state tests were tightened to check every defined destination rather than only a sample of destinations.
- **Corrections made after review:** Expanded the final-state test assertions; production state-machine logic was unchanged.
- **Actual tests and commands run:** `node --test` — 43 tests passed, 0 failed.
- **Final outcome:** The state machine and focused tests were completed successfully.

### Prompt 5: Integrate cancellation with the booking state machine
- **AI tool used:** Codex.
- **Task or objective:** Make existing inventory cancellation respect Build 3 transition rules without changing booking creation or record structure.
- **Summary of the prompt given:** Import and reuse `assertTransition`; validate before changing status or restoring inventory; preserve the existing already-cancelled error; test pending, refunded and checked-in cancellation using controlled test setup.
- **Summary of AI-generated output:** Updated `cancelBooking` to call `assertTransition(booking.status, 'cancelled')` before inventory mutation, and added inventory tests for valid and invalid cancellation paths.
- **Human review findings:** The original cancellation implementation restored tickets before changing the status, so invalid terminal-state cancellations could incorrectly restore inventory.
- **Corrections made after review:** Moved transition validation before tier lookup, inventory restoration and status mutation. Added assertions that invalid cancellation leaves both availability and status unchanged.
- **Actual tests and commands run:** `node --test` — 47 tests passed, 0 failed.
- **Final outcome:** Pending bookings cancel normally; cancelled, refunded and checked-in bookings follow the required error and transition behavior.

### Prompt 6: Server configuration and startup
- **AI tool used:** Codex.
- **Task or objective:** Complete Build 3 server configuration, guarded startup and the npm start script using only Node.js built-ins.
- **Summary of the prompt given:** Create `src/config.js` to validate `PORT` with a default of 3000; create `src/server.js` that reuses `createApp`, starts only when executed directly, logs the listening port and handles startup errors; preserve existing package scripts and add `start`.
- **Summary of AI-generated output:** Added `getPort(environment)` with TCP port validation, exported `startServer()` using the existing HTTP application, added a direct-entry guard and startup error logging, updated `package.json`, and added isolated configuration and startup tests.
- **Human review findings:** The existing application and `/health` endpoint were reused without changes. PowerShell blocked the `npm.ps1` wrapper because of execution policy, so the equivalent `npm.cmd` command was used for verification.
- **Corrections made after review:** No implementation corrections were necessary after review; only the test command was adjusted for the local PowerShell restriction.
- **Actual tests and commands run:** `node --test` — 51 tests passed, 0 failed. `npm.cmd test` — 51 tests passed, 0 failed. A package-script check confirmed `start` is `node src/server.js`.
- **Final outcome:** Configuration, guarded startup, error handling, npm startup script and health-endpoint verification were completed successfully.

### Prompt 7: Build 3 tests and verification
- **AI tool used:** Codex.
- **Task or objective:** Verify the completed Build 3 state machine, cancellation integration and server startup work without modifying unrelated files.
- **Summary of the prompt given:** Run the built-in Node test suite and validate the new configuration, startup, cancellation and state-machine behavior against the existing domain and HTTP tests.
- **Summary of AI-generated output:** The completed test suite exercised booking transitions, cancellation safeguards, isolated port configuration, direct server startup through the existing app, `/health`, routing and prior domain behavior.
- **Human review findings:** The first `npm test` attempt was blocked by the machine's PowerShell execution policy. The configured test command itself was verified successfully through `npm.cmd test`.
- **Corrections made after review:** Used `node --test` and then `npm.cmd test` to run the same configured Node test runner without changing project code.
- **Actual tests and commands run:** `node --test` — 51 tests passed, 0 failed. `npm.cmd test` — 51 tests passed, 0 failed. Static problem checks reported no errors in the new configuration, server and test files.
- **Final outcome:** Build 3 remaining implementation and verification work passed with no unrelated file changes.
