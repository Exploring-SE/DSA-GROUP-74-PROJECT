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
### Prompt 1: Build 2 implementation (docs/build-2.md)
- **What I asked:** Build event search, filtering, sorting, publishing, and tests for Build 2, following the prompt's rules for dates, money, errors, and avoiding input mutation.
- **What came back:** Added `sorting.js`, `eventSearch.js`, publishing and unpublishing in `inventory.js`, tests in `test/`, and an `npm test` script in `package.json`.
- **What was wrong (or "nothing"):** The first version could publish but not unpublish events, and it did not identify missing event details. I added `unpublishEvent`, required-field validation, and tests for all three S04 criteria. The organizer login and button-confirmation UI are outside this domain implementation.
- **Verification:** `npm.cmd test` passed all 23 tests. No other prompt rules were unclear.