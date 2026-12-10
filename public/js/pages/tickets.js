import { getBookings } from '../api.js';
import { getToken } from '../session.js';
const status = document.querySelector('#status');
const list = document.querySelector('#bookings');
function text(tag, value) { const node = document.createElement(tag); node.textContent = value; return node; }
if (!getToken()) { window.location.href = '/login.html'; } else {
  getBookings().then((bookings) => {
    if (!bookings.length) { status.textContent = 'You have no bookings yet.'; return; }
    list.replaceChildren(...bookings.map((booking) => { const card = document.createElement('article'); card.className = 'event-card'; card.append(text('h3', booking.reference), text('p', `${booking.status} · ${booking.quantity} ticket(s)`), text('p', `₦${(booking.priceCents / 100).toFixed(2)}`)); return card; }));
  }).catch((error) => { status.textContent = error.message; });
}
