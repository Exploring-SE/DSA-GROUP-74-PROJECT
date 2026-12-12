import { createBooking, getEvent, joinWaitlist, pay } from '../api.js';
import { el, formatCents, formatDateTime } from '../ui.js';

const eventContent = document.querySelector('#event-content');
const pageStatus = document.querySelector('#page-status');
const tierList = document.querySelector('#tier-list');
const checkoutPanel = document.querySelector('#checkout-panel');
const confirmation = document.querySelector('#confirmation');
const paymentForm = document.querySelector('#payment-form');
let currentEvent;
let countdownTimer;
let secondsRemaining = 600;
let currentBooking;

function showStatus(message, type = '') {
  pageStatus.textContent = message;
  pageStatus.className = 'page-status ' + type;
  pageStatus.hidden = !message;
}

function tierCard(tier) {
  const soldOut = tier.available === 0;
  if (soldOut) {
    const joinButton = el('button', {
      className: 'button button-quiet',
      type: 'button',
      text: 'Join waitlist',
    });
    joinButton.addEventListener('click', async () => {
      joinButton.disabled = true;
      joinButton.textContent = 'Joining…';
      try {
        await joinWaitlist({
          eventId: currentEvent.id,
          tierId: tier.id,
          quantity: 1,
        });
        joinButton.textContent = 'Joined waitlist';
        showStatus('You joined the waitlist. We will offer you the next seat.', 'success');
      } catch (error) {
        showStatus(error.message, 'error');
        joinButton.disabled = false;
        joinButton.textContent = 'Join waitlist';
      }
    });
    return el('article', { className: 'tier-card tier-sold-out' }, [
      el('div', { className: 'tier-copy' }, [
        el('h3', { text: tier.name }),
        el('p', { text: 'This tier is fully booked.' }),
      ]),
      el('div', { className: 'tier-action' }, [
        el('strong', { text: formatCents(tier.priceCents) }),
        joinButton,
      ]),
    ]);
  }

  const quantity = el('input', { id: 'quantity-' + tier.id, type: 'number', min: 1, max: Math.min(10, tier.available || 1), value: soldOut ? 0 : 1, disabled: soldOut, 'aria-label': 'Quantity for ' + tier.name });
  const form = el('form', { className: 'tier-form' });
  const submit = el('button', { className: soldOut ? 'button button-disabled' : 'button button-dark', type: 'submit', disabled: soldOut, text: soldOut ? 'Sold out' : 'Choose tickets' });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (soldOut) return;
    submit.disabled = true;
    submit.textContent = 'Holding your seats…';
    try {
      currentBooking = await createBooking({ eventId: currentEvent.id, tierId: tier.id, customerName: 'Afterglow guest', quantity: Number(quantity.value) });
      openCheckout(tier);
    } catch (error) {
      showStatus(error.message, 'error');
      submit.disabled = false;
      submit.textContent = 'Choose tickets';
    }
  });
  form.append(el('div', { className: 'quantity-control' }, [el('label', { for: quantity.id, text: 'Qty' }), quantity]), submit);
  return el('article', { className: 'tier-card' + (soldOut ? ' tier-sold-out' : '') }, [
    el('div', { className: 'tier-copy' }, [el('h3', { text: tier.name }), el('p', { text: soldOut ? 'This tier is fully booked.' : tier.available + ' remaining' })]),
    el('div', { className: 'tier-action' }, [el('strong', { text: formatCents(tier.priceCents) }), form]),
  ]);
}

function renderEvent(event) {
  currentEvent = event;
  document.title = event.title + ' — Afterglow';
  document.querySelector('#event-category').textContent = event.category;
  document.querySelector('#event-title').textContent = event.title;
  document.querySelector('#event-description').textContent = event.description;
  document.querySelector('#event-date').textContent = formatDateTime(event.date);
  document.querySelector('#event-location').textContent = event.venue + ', ' + event.city;
  const image = document.querySelector('#event-image');
  const photo = el('img', { src: event.imageUrl, alt: event.title + ' event image' });
  photo.addEventListener('error', () => {
    photo.removeAttribute('src');
    photo.classList.add('image-fallback');
  });
  image.replaceChildren(photo);
  tierList.replaceChildren(...event.tiers.map(tierCard));
  eventContent.hidden = false;
}

function openCheckout(tier) {
  checkoutPanel.hidden = false;
  checkoutPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelector('#order-summary').replaceChildren(
    el('div', { className: 'summary-label', text: 'Your selection' }),
    el('h3', { text: currentEvent.title }),
    el('p', { text: tier.name + ' · ' + currentBooking.quantity + ' ' + (currentBooking.quantity === 1 ? 'ticket' : 'tickets') }),
    el('p', { className: 'summary-date', text: formatDateTime(currentEvent.date) }),
    el('div', { className: 'summary-total' }, [el('span', { text: 'Total' }), el('strong', { text: formatCents(currentBooking.priceCents) })]),
    el('div', { className: 'summary-reference' }, [el('span', { text: 'Held under' }), el('strong', { text: currentBooking.reference })]),
  );
  secondsRemaining = 600;
  updateCountdown();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(updateCountdown, 1000);
}

function updateCountdown() {
  const countdown = document.querySelector('#countdown');
  if (secondsRemaining <= 0) {
    clearInterval(countdownTimer);
    countdown.textContent = 'Expired';
    document.querySelector('#pay-button').disabled = true;
    const message = document.querySelector('#payment-message');
    message.textContent = 'This client-side hold has expired. Start again to choose fresh seats.';
    message.hidden = false;
    return;
  }
  countdown.textContent = String(Math.floor(secondsRemaining / 60)).padStart(2, '0') + ':' + String(secondsRemaining % 60).padStart(2, '0');
  secondsRemaining -= 1;
}

paymentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#pay-button');
  const message = document.querySelector('#payment-message');
  button.disabled = true;
  message.hidden = true;
  try {
    const paidBooking = await pay(currentBooking.reference, { token: document.querySelector('#payment-token').value.trim() });
    clearInterval(countdownTimer);
    checkoutPanel.hidden = true;
    confirmation.hidden = false;
    document.querySelector('#booking-reference').textContent = paidBooking.reference;
    confirmation.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    message.textContent = error.code === 'PAYMENT_DECLINED' ? 'That token was declined. Your seats are still held — try again.' : error.message;
    message.className = 'payment-message error';
    message.hidden = false;
    button.disabled = false;
  }
});

const eventId = new URLSearchParams(window.location.search).get('id');
if (!eventId) showStatus('Choose an event from the discovery page.', 'error');
else getEvent(eventId).then((event) => {
  if (!event) throw new Error('This event could not be found.');
  renderEvent(event);
}).catch((error) => {
  if (error.code === 'UNAUTHENTICATED') window.location.href = '/login.html';
  showStatus(error.message, 'error');
});
