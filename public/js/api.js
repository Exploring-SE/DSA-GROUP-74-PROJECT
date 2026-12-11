import { cloneEvent, mockEvents } from './mockData.js';

const events = mockEvents.map(cloneEvent);
const bookings = new Map();
const attendeeId = 'mock-attendee';

function wait(value) { return new Promise((resolve) => setTimeout(() => resolve(value), 120)); }
function totalAvailable(event) { return event.tiers.reduce((sum, tier) => sum + tier.available, 0); }
function startingPrice(event) { return event.tiers.length ? Math.min(...event.tiers.map((tier) => tier.priceCents)) : null; }
function matchesDate(event, from, to) {
  const time = new Date(event.date).getTime();
  if (from && time < new Date(from + 'T00:00:00').getTime()) return false;
  if (to) {
    const exclusiveEnd = new Date(to + 'T00:00:00');
    exclusiveEnd.setDate(exclusiveEnd.getDate() + 1);
    if (time >= exclusiveEnd.getTime()) return false;
  }
  return true;
}

export async function listEvents(options = {}) {
  const { q = '', city = '', maxPriceCents, from = '', to = '', onlyAvailable = false, sort = 'date' } = options;
  const query = q.trim().toLowerCase();
  const maxPrice = maxPriceCents === '' || maxPriceCents === undefined ? undefined : Number(maxPriceCents);
  const result = events.filter((event) => event.published)
    .filter((event) => !query || (event.title + ' ' + event.venue + ' ' + event.city + ' ' + event.category).toLowerCase().includes(query))
    .filter((event) => !city || event.city.toLowerCase() === city.toLowerCase())
    .filter((event) => maxPrice === undefined || (startingPrice(event) !== null && startingPrice(event) <= maxPrice))
    .filter((event) => matchesDate(event, from, to))
    .filter((event) => !onlyAvailable || totalAvailable(event) > 0)
    .map((event) => ({ ...cloneEvent(event), available: totalAvailable(event), startingPriceCents: startingPrice(event) }));
  result.sort((left, right) => {
    if (sort === 'price') return (left.startingPriceCents ?? Number.POSITIVE_INFINITY) - (right.startingPriceCents ?? Number.POSITIVE_INFINITY);
    if (sort === 'availability') return right.available - left.available;
    return new Date(left.date) - new Date(right.date) || left.title.localeCompare(right.title);
  });
  return wait(result);
}

export async function getEvent(eventId) { return wait(cloneEvent(events.find((event) => event.id === eventId))); }

export async function createBooking({ eventId, tierId, customerName = 'Guest', quantity = 1, userId = attendeeId }) {
  const event = events.find((candidate) => candidate.id === eventId);
  const tier = event?.tiers.find((candidate) => candidate.id === tierId);
  if (!event || !tier) throw new Error('This ticket tier could not be found.');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) throw new Error('Choose between 1 and 10 tickets.');
  if (quantity > tier.available) throw new Error('There are not enough tickets available.');
  tier.available -= quantity;
  const booking = { id: 'mock-booking-' + Date.now() + '-' + Math.random().toString(16).slice(2), reference: 'AF-' + Math.random().toString(36).slice(2, 8).toUpperCase(), eventId, tierId, userId, customerName, quantity, priceCents: tier.priceCents * quantity, status: 'pending' };
  bookings.set(booking.reference, booking);
  return wait({ ...booking });
}

export async function pay(reference, { token } = {}) {
  const booking = bookings.get(reference);
  if (!booking) throw new Error('Booking not found.');
  if (booking.status === 'paid') {
    const error = new Error('This booking has already been paid.');
    error.code = 'ALREADY_PAID';
    throw error;
  }
  if (token !== 'tok_success') {
    const error = new Error('Payment was declined. Try the mock success token to continue.');
    error.code = 'PAYMENT_DECLINED';
    throw error;
  }
  booking.status = 'paid';
  return wait({ ...booking });
}
