import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const BOOKING_COUNT = 100_000;
const LOOKUP_COUNT = 500;

const bookings = [];
const bookingsByReference = new Map();

// Prepare the same booking records for both lookup approaches.
for (let index = 0; index < BOOKING_COUNT; index += 1) {
  const booking = {
    reference: randomUUID(),
    bookingNumber: index + 1,
  };

  bookings.push(booking);
  bookingsByReference.set(booking.reference, booking);
}

// Use the same 500 references for Array.find() and Map.get().
const referencesToLookUp = bookings
  .slice(0, LOOKUP_COUNT)
  .map((booking) => booking.reference);

// Check correctness before timing the lookup operations.
for (let index = 0; index < LOOKUP_COUNT; index += 1) {
  const expectedBooking = bookings[index];
  const reference = referencesToLookUp[index];

  if (bookings.find((booking) => booking.reference === reference) !== expectedBooking) {
    throw new Error('Array.find() returned the wrong booking record.');
  }

  if (bookingsByReference.get(reference) !== expectedBooking) {
    throw new Error('Map.get() returned the wrong booking record.');
  }
}

// Array.find() checks records from the beginning until it finds a match.
// Its lookup complexity is O(n), where n is the number of bookings.
let arrayChecksum = 0;
const arrayStart = performance.now();
for (const reference of referencesToLookUp) {
  const booking = bookings.find((item) => item.reference === reference);
  arrayChecksum += booking.bookingNumber;
}
const arrayTime = performance.now() - arrayStart;

// Map.get() uses the map's key structure for expected O(1) lookup time.
let mapChecksum = 0;
const mapStart = performance.now();
for (const reference of referencesToLookUp) {
  const booking = bookingsByReference.get(reference);
  mapChecksum += booking.bookingNumber;
}
const mapTime = performance.now() - mapStart;

if (arrayChecksum !== mapChecksum) {
  throw new Error('The lookup approaches returned different booking records.');
}

const slowerApproach = arrayTime >= mapTime ? 'Array.find()' : 'Map.get()';
const fasterApproach = arrayTime >= mapTime ? 'Map.get()' : 'Array.find()';
const performanceDifference = Math.max(arrayTime, mapTime) / Math.max(Math.min(arrayTime, mapTime), Number.EPSILON);

console.log(`Number of bookings: ${BOOKING_COUNT}`);
console.log(`Number of lookup operations: ${LOOKUP_COUNT}`);
console.log(`Array.find() execution time: ${arrayTime.toFixed(3)} ms`);
console.log(`Map.get() execution time: ${mapTime.toFixed(3)} ms`);
console.log(
  `Approximate performance difference: ${slowerApproach} was ${performanceDifference.toFixed(2)}x slower than ${fasterApproach}.`,
);
console.log('Array.find() is O(n); Map.get() has expected O(1) lookup complexity.');
