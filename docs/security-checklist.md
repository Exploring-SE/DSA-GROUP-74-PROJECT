# Build 9 security checklist

| Check | Where it is enforced |
| --- | --- |
| Authenticate requests and distinguish staff from attendee and organizer roles | `requireUser` and `requireRole` in `src/http/guards.js`. The check-in route requires staff. Signup creates attendees. |
| Keep tickets private | The ticket route in `src/http/app.js` requires the owning attendee and a paid booking. API responses use `Cache-Control: no-store`. |
| Validate the event and booking state | `createCheckinService` verifies the event ID format. `checkInPaidBooking` checks the booking reference, event, paid state and unused timestamp together. |
| Sign tickets with HMAC-SHA256 | `signTicketToken` in `src/lib/ticketToken.js` signs the encoded booking reference and issued-at time. |
| Verify signatures in constant time | `verifyTicketToken` rejects malformed encoding and checks buffer lengths before using `timingSafeEqual`. |
| Keep signing secrets separate | `assertTicketSecret` rejects missing or shared secrets. The CLI asserts both before starting. |
| Reject forged, cancelled, refunded and unpaid bookings | `verifyTicketToken` validates authenticity. The check-in service checks current SQLite state on every scan. |
| Admit once under simultaneous scans | `checkInPaidBooking` uses one parameterized conditional SQLite UPDATE. The losing request reads the already-recorded timestamp. |
| Limit login and scan attempts | `createRateLimiter` uses independent per-IP counters with expiry and a bounded Map. The HTTP server uses the socket IP and sends 429 plus Retry-After. |
| Restrict browser resource loading | `applySecurityHeaders` sets CSP, nosniff and Referrer-Policy before routing. The CSP allows same-origin scripts, local styles and existing Unsplash images. |
| Limit and validate input | `readJsonBody` counts bytes before parsing JSON. The service validates event ID and the token decoder validates shape, fields and length. |
| Keep personal data and secrets out of the token and Git | The signed payload has exactly two fields. `.env.example` has placeholders and `.gitignore` excludes private environment and SQLite files. |
| Verify protections | `test/build9.test.js` covers invalid signatures, private issuance, unauthorized roles, race conditions, stale bookings, replay, request limits and security headers. |

The course application uses one process, so rate-limit state resets on restart and is local to that process. The present schema has no staff-to-event assignment records. Staff access is role-based and a token must match the requested event. One token covers one booking, including its quantity. A copied token can be used before its legitimate holder checks in. Use TLS when sharing or hosting the application. Preserve the ticket secret across restarts to keep issued tickets valid.
