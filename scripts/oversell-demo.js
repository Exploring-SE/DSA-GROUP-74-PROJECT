import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';

const databasePath = resolve('data/oversell-demo.sqlite');
mkdirSync(resolve('data'), { recursive: true });
const repository = createSqliteRepository(databasePath);
const eventService = createEventService(repository);
const bookingService = createBookingService(repository, createMockPaymentGateway());

try {
  const event = await eventService.createEvent({
    title: `Oversell Demo ${Date.now()}`,
    city: 'Lagos',
    venue: 'Demo Hall',
    date: '2026-12-31'
  });
  const tier = await eventService.addTier(event.id, {
    name: 'Last Ticket',
    priceCents: 1000,
    capacity: 51
  });
  await eventService.publishEvent(event.id);

  for (let index = 0; index < 50; index += 1) {
    await bookingService.createBooking({
      userId: `setup-user-${index}`,
      eventId: event.id,
      tierId: tier.id,
      customerName: `Setup User ${index}`,
      quantity: 1
    });
  }

  const attempts = Array.from({ length: 50 }, (_, index) =>
    bookingService.createBooking({
      userId: `race-user-${index}`,
      eventId: event.id,
      tierId: tier.id,
      customerName: `Race User ${index}`,
      quantity: 1
    })
  );
  const results = await Promise.all(attempts.map((attempt) =>
    attempt.then(
      (booking) => ({ success: true, booking }),
      (error) => ({ success: false, error }),
    )
  ));
  const successfulBookings = results.filter((result) => result.success);
  const failedBookings = results.filter((result) => !result.success);
  const storedTier = await repository.getTier(tier.id);
  const logicalSeatsSold = 50 + successfulBookings.length;

  console.log(JSON.stringify({
    attemptedBookings: attempts.length,
    successfulBookings: successfulBookings.length,
    soldOutFailures: failedBookings.filter(({ error }) => error.code === 'SOLD_OUT').length,
    capacity: storedTier.capacity,
    storedSeatsSold: storedTier.capacity - storedTier.available,
    logicalSeatsSold,
    oversoldBy: Math.max(0, logicalSeatsSold - storedTier.capacity)
  }, null, 2));
} finally {
  await repository.close();
}
