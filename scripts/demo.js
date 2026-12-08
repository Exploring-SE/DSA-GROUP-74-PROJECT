import {
  addTier,
  bookTickets,
  cancelBooking,
  createEvent,
  createStore,
  joinWaitlist,
  processNextWaitlistedCustomer,
} from '../src/domain/inventory.js';

const store = createStore();
const event = createEvent(store, {
  title: 'Summer Music Festival',
  city: 'Lagos',
  venue: 'Main Arena',
  date: '2027-07-15',
});
const tier = addTier(store, event.id, { name: 'General admission', priceCents: 5000, capacity: 2 });

console.log(`Event: ${event.title}`);
const firstBooking = bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Abdulquadri', quantity: 1 });
bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Grace', quantity: 1 });
console.log(`Tickets sold: ${tier.capacity - tier.available}/${tier.capacity}`);

try {
  bookTickets(store, { eventId: event.id, tierId: tier.id, customerName: 'Daniel', quantity: 1 });
} catch (error) {
  console.log(`Booking refused for Daniel: ${error.code} (${error.message})`);
}

joinWaitlist(store, { eventId: event.id, tierId: tier.id, customerName: 'Favour' });
joinWaitlist(store, { eventId: event.id, tierId: tier.id, customerName: 'Isaac' });
console.log(`Waitlist: ${store.waitlists.get(tier.id).size} customers`);

cancelBooking(store, firstBooking.id);
console.log(`Booking cancelled for ${firstBooking.customerName}. Tickets available: ${tier.available}`);
const promotedBooking = processNextWaitlistedCustomer(store, event.id, tier.id);
console.log(`${promotedBooking.customerName} left the waitlist and received a ticket.`);
console.log(`${store.waitlists.get(tier.id).peek().customerName} is now next in line.`);
