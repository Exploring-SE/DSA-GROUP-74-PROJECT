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