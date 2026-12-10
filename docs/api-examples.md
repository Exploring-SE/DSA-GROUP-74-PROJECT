# Build 7 API examples

Start the server with `npm.cmd start`. Provision an organizer through the trusted seed process first:

```powershell
$env:AUTH_TOKEN_SECRET = 'replace-with-a-long-development-secret'
$env:SEED_ORGANIZER_PASSWORD = 'organizer-password-123'
$env:SEED_STAFF_PASSWORD = 'staff-password-123'
npm.cmd run seed
npm.cmd start
```

Run these PowerShell-friendly `curl.exe` examples in order. Public signup creates an attendee only.

```powershell
$base = 'http://localhost:3000'

$organizer = curl.exe -s -X POST "$base/api/auth/login" `
  -H 'Content-Type: application/json' `
  --data-raw '{"email":"organizer@example.com","password":"organizer-password-123"}' `
  | ConvertFrom-Json
$organizerToken = $organizer.token

$event = curl.exe -s -X POST "$base/api/events" `
  -H "Authorization: Bearer $organizerToken" `
  -H 'Content-Type: application/json' `
  --data-raw '{"title":"Build 7 Concert","city":"Lagos","venue":"Civic Center","date":"2026-12-20"}' `
  | ConvertFrom-Json
$eventId = $event.id

$tier = curl.exe -s -X POST "$base/api/events/$eventId/tiers" `
  -H "Authorization: Bearer $organizerToken" `
  -H 'Content-Type: application/json' `
  --data-raw '{"name":"General","priceCents":5000,"capacity":10}' `
  | ConvertFrom-Json
$tierId = $tier.id

curl.exe -s -X POST "$base/api/events/$eventId/publish" -H "Authorization: Bearer $organizerToken"
curl.exe -s "$base/api/events?q=Concert&city=Lagos&maxPriceCents=5000&sort=date"

$attendee = curl.exe -s -X POST "$base/api/auth/signup" `
  -H 'Content-Type: application/json' `
  --data-raw '{"email":"attendee@example.com","password":"attendee-password-123"}' `
  | ConvertFrom-Json
$attendeeToken = $attendee.token

$booking = curl.exe -s -X POST "$base/api/bookings" `
  -H "Authorization: Bearer $attendeeToken" `
  -H 'Content-Type: application/json' `
  --data-raw "{\"eventId\":\"$eventId\",\"tierId\":\"$tierId\",\"customerName\":\"Attendee One\",\"quantity\":1}" `
  | ConvertFrom-Json
$reference = $booking.reference

curl.exe -s -X POST "$base/api/bookings/$reference/pay" `
  -H "Authorization: Bearer $attendeeToken" -H 'Content-Type: application/json' `
  --data-raw '{"token":"tok_success"}'
curl.exe -s "$base/api/bookings" -H "Authorization: Bearer $attendeeToken"
curl.exe -s -X POST "$base/api/events/$eventId/unpublish" -H "Authorization: Bearer $organizerToken"
```

Use `tok_declined` to test a declined payment; the booking remains pending and can be retried with `tok_success`.
