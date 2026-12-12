import {
  acceptWaitlistOffer,
  cancelBooking,
  getBookings,
  getEvent,
  getTicketToken,
  getWaitlistOffers,
} from '../api.js';
import { getToken } from '../session.js';
import { el, formatCents } from '../ui.js';

const status = document.querySelector('#status');
const list = document.querySelector('#bookings');
const offers = document.querySelector('#offers');
const offerTimers = new Map();

function calculateRefund(amountCents, startsAt, now = Date.now()) {
  const startTime = new Date(startsAt).getTime();
  const timeBeforeStart = startTime - now;
  if (!Number.isFinite(startTime) || now >= startTime) return null;
  if (timeBeforeStart >= 7 * 24 * 60 * 60 * 1000) return Math.floor(amountCents);
  if (timeBeforeStart >= 2 * 24 * 60 * 60 * 1000) return Math.floor(amountCents / 2);
  return 0;
}

function cancellationCard(booking, event) {
  const refundCents = booking.status === 'paid' && event
    ? calculateRefund(booking.priceCents, event.date)
    : booking.status === 'paid'
      ? null
      : 0;

  const cancelButton = el('button', {
    className: 'button button-quiet',
    type: 'button',
    text: 'Cancel booking',
  });
  const refundText = el('p', {
    className: 'booking-refund',
    text: refundCents === null
      ? 'Refund details are unavailable.'
      : refundCents === 0
        ? 'Refund: 0. Seats will still be released.'
        : `Refund: ${formatCents(refundCents)}.`,
  });

  cancelButton.addEventListener('click', () => {
    const confirmation = el('div', { className: 'cancel-confirmation' }, [
      el('p', {
        text: refundCents === null
          ? 'Cancel this booking?'
          : `Cancel and refund ${formatCents(refundCents)}?`,
      }),
      el('button', {
        className: 'button button-accent',
        type: 'button',
        text: 'Yes, cancel',
        onClick: async (clickEvent) => {
          const confirmButton = clickEvent.currentTarget;
          confirmButton.disabled = true;
          try {
            await cancelBooking(booking.reference);
            status.textContent = 'Booking cancelled.';
            window.location.reload();
          } catch (error) {
            status.textContent = error.message;
          }
        },
      }),
      el('button', {
        className: 'button button-quiet',
        type: 'button',
        text: 'Keep booking',
        onClick: () => confirmation.remove(),
      }),
    ]);
    cancelButton.after(confirmation);
  });

  const details = [
    el('h3', { text: booking.reference }),
    el('p', { text: `${booking.status} · ${booking.quantity} ticket(s)` }),
    el('p', { text: formatCents(booking.priceCents) }),
  ];
  if (booking.status === 'pending' || booking.status === 'paid') {
    details.push(refundText, cancelButton);
  }
  if (booking.status === 'checked_in' && booking.checkedInAt) {
    details.push(el('p', { text: `Checked in at ${new Date(booking.checkedInAt).toLocaleString()}` }));
  }
  if (booking.status === 'paid') details.push(ticketPanel(booking.reference));
  return el('article', { className: 'booking-card' }, details);
}

function ticketPanel(reference) {
  const panel = el('div');
  const message = el('p', { text: 'Loading ticket token…' });
  panel.append(message);
  getTicketToken(reference).then(({ token }) => {
    const fallback = el('textarea', { className: 'ticket-token' });
    fallback.readOnly = true;
    fallback.value = token;
    fallback.setAttribute('aria-label', 'Signed ticket token');
    panel.append(fallback);
    const qr = el('div', { className: 'ticket-qr', role: 'img', 'aria-label': 'Ticket QR code' });
    try {
      // The vendored SVG renderer reuses an internal ID. Each ticket gets its own scope.
      const host = el('div');
      qr.attachShadow({ mode: 'open' }).append(host);
      new globalThis.QRCode(host, { text: token, useSVG: true });
      panel.insertBefore(qr, fallback);
      message.textContent = 'Show the QR code or copy the token for staff check-in.';
    } catch {
      message.textContent = 'QR code unavailable. Copy the token for staff check-in.';
    }
  }).catch(() => {
    message.textContent = 'Ticket unavailable. Refresh the page to check the booking status.';
  });
  return panel;
}

function renderOffer(offer) {
  const card = el('article', { className: 'offer-card' });
  const countdown = el('strong', { text: '' });
  const acceptButton = el('button', {
    className: 'button button-accent',
    type: 'button',
    text: 'Accept',
  });

  acceptButton.addEventListener('click', async () => {
    acceptButton.disabled = true;
    try {
      await acceptWaitlistOffer(offer.id);
      status.textContent = 'Waitlist offer accepted.';
      window.location.reload();
    } catch (error) {
      status.textContent = error.message;
      acceptButton.disabled = false;
    }
  });

  card.append(
    el('div', {}, [
      el('p', { className: 'eyebrow', text: 'Waitlist offer' }),
      el('h3', { text: `${offer.quantity} ticket(s) are held for you` }),
    ]),
    el('div', { className: 'offer-action' }, [
      el('span', { text: 'Expires in' }),
      countdown,
      acceptButton,
    ]),
  );

  function updateOfferCountdown() {
    const remaining = Math.max(0, Math.floor((offer.expiresAt - Date.now()) / 1000));
    if (remaining <= 0) {
      countdown.textContent = 'Expired';
      acceptButton.disabled = true;
      clearInterval(offerTimers.get(offer.id));
      return;
    }
    countdown.textContent =
      `${String(Math.floor(remaining / 60)).padStart(2, '0')}:` +
      `${String(remaining % 60).padStart(2, '0')}`;
  }

  updateOfferCountdown();
  offerTimers.set(offer.id, setInterval(updateOfferCountdown, 1000));
  return card;
}

async function loadPage() {
  if (!getToken()) {
    window.location.href = '/login.html';
    return;
  }

  try {
    const [bookings, waitlistOffers] = await Promise.all([
      getBookings(),
      getWaitlistOffers(),
    ]);

    if (!bookings.length) {
      status.textContent = 'You have no bookings yet.';
    } else {
      const cards = [];
      for (const booking of bookings) {
        // Historical bookings remain visible without an admission token.
        let event;
        try {
          event = await getEvent(booking.eventId);
        } catch {
          event = undefined;
        }
        cards.push(cancellationCard(booking, event));
      }
      list.replaceChildren(...cards);
      status.textContent = '';
    }

    const activeOffers = waitlistOffers.filter((offer) =>
      offer.status === 'offered' && offer.expiresAt > Date.now(),
    );
    offers.replaceChildren(...activeOffers.map(renderOffer));
  } catch (error) {
    status.textContent = error.message;
  }
}

loadPage();
