import { createClock } from '../lib/clock.js';
import { createSeatService } from '../services/seatService.js';
import { DomainError } from '../domain/errors.js';

export async function runMaintenance(options = {}, second, third, fourth) {
  let repository;
  let seats;
  let clock;
  let holdTimeMs;

  if (options && typeof options === 'object' && !Array.isArray(options)) {
    repository = options.repository;
    seats = options.seatService;
    clock = options.clock ?? createClock();
    holdTimeMs = options.holdTimeMs ?? options.holdTime ?? 15 * 60 * 1000;
  } else {
    repository = options;
    seats = second;
    clock = third ?? createClock();
    holdTimeMs = fourth ?? 15 * 60 * 1000;
  }

  if (!repository) {
    throw new DomainError('A repository is required.', 'VALIDATION');
  }
  if (typeof repository.listPendingBookings !== 'function') {
    throw new DomainError('Repository does not support maintenance.', 'INVALID_STATE');
  }

  const pendingBookings = await repository.listPendingBookings();
  const expiredBookingIds = [];
  const freedTierIds = [];
  const now = clock.now();

  for (const booking of pendingBookings) {
    const createdAt = Number.isFinite(Number(booking.createdAt))
      ? Number(booking.createdAt)
      : now;
    if (now - createdAt < holdTimeMs) continue;

    try {
      if (typeof repository.cancelAndReleaseBooking === 'function') {
        await repository.cancelAndReleaseBooking(booking.reference, 'pending', 'expired');
      } else if (typeof repository.compareAndSetBookingStatus === 'function') {
        await repository.compareAndSetBookingStatus(
          booking.reference,
          'pending',
          'cancelled',
        );
      } else {
        await repository.updateBookingStatus(booking.reference, 'cancelled');
      }
      if (typeof repository.cancelAndReleaseBooking !== 'function' && typeof repository.releaseBookingSeats === 'function') {
        await repository.releaseBookingSeats(booking.id);
      }
      expiredBookingIds.push(booking.id);
      if (!freedTierIds.includes(booking.tierId)) {
        freedTierIds.push(booking.tierId);
      }
    } catch (error) {
      if (error?.code !== 'ALREADY_CANCELLED' && error?.code !== 'INVALID_TRANSITION') {
        throw error;
      }
    }
  }

  const offers = [];
  if (seats && typeof seats.expireOffers === 'function') {
    offers.push(...await seats.expireOffers());
  }
  if (seats && typeof seats.offerNext === 'function') {
    const waitlistTierIds = typeof repository.listWaitlistTierIds === 'function'
      ? await repository.listWaitlistTierIds()
      : [];
    for (const tierId of [...new Set([...freedTierIds, ...waitlistTierIds])]) {
      const tier = await repository.getTier(tierId);
      if (tier) {
        const offer = await seats.offerNext(tier.eventId, tierId);
        if (offer) offers.push(offer);
      }
    }
  }

  return { cancelledBookingIds: expiredBookingIds, offers };
}

export function createMaintenanceJob(options = {}) {
  return () => runMaintenance(options);
}

export const runMaintenanceJob = runMaintenance;
