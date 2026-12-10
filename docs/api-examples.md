# Build 4 API examples

Start the server with `npm.cmd start` in one PowerShell window. These examples use `curl.exe`, which avoids PowerShell's `curl` alias. Run them in order.

```powershell
$base = 'http://localhost:3000'

$event = curl.exe -s -X POST "$base/api/events" `
  -H 'x-user-id: organizer-1' `
  -H 'Content-Type: application/json' `
  --data-raw '{"title":"Build 4 Concert","city":"Lagos","venue":"Civic Center","date":"2026-12-20"}' `
  | ConvertFrom-Json
$eventId = $event.id

$tier = curl.exe -s -X POST "$base/api/events/$eventId/tiers" `
  -H 'x-user-id: organizer-1' `
  -H 'Content-Type: application/json' `
  --data-raw '{"name":"General","priceCents":5000,"capacity":10}' `
  | ConvertFrom-Json
$tierId = $tier.id

curl.exe -s -X POST "$base/api/events/$eventId/publish" `
  -H 'x-user-id: organizer-1'

curl.exe -s "$base/api/events?q=Concert&city=Lagos&maxPriceCents=5000&sort=date"

$booking = curl.exe -s -X POST "$base/api/bookings" `
  -H 'x-user-id: attendee-1' `
  -H 'Content-Type: application/json' `
  --data-raw "{\"eventId\":\"$eventId\",\"tierId\":\"$tierId\",\"customerName\":\"Attendee One\",\"quantity\":1}" `
  | ConvertFrom-Json
$reference = $booking.reference

curl.exe -s -X POST "$base/api/bookings/$reference/pay" `
  -H 'x-user-id: attendee-1' `
  -H 'Content-Type: application/json' `
  --data-raw '{"token":"tok_success"}'

$cancelBooking = curl.exe -s -X POST "$base/api/bookings" `
  -H 'x-user-id: attendee-1' `
  -H 'Content-Type: application/json' `
  --data-raw "{\"eventId\":\"$eventId\",\"tierId\":\"$tierId\",\"customerName\":\"Attendee One\",\"quantity\":1}" `
  | ConvertFrom-Json
$cancelReference = $cancelBooking.reference

curl.exe -s -X POST "$base/api/bookings/$cancelReference/cancel" `
  -H 'x-user-id: attendee-1'

curl.exe -s -X POST "$base/api/events/$eventId/unpublish" `
  -H 'x-user-id: organizer-1'
```

Payment uses the mock token `tok_success`; `tok_declined` can be used to test a declined payment without changing the booking from `pending`.
