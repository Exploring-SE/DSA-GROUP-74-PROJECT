import { listEvents } from '../api.js';
import { el, formatCents } from '../ui.js';

const filterForm = document.querySelector('#event-filters');
const eventList = document.querySelector('#event-list');
const emptyState = document.querySelector('#empty-state');
const resultCount = document.querySelector('#result-count');
const citySelect = document.querySelector('#city');

function populateCities() {
  for (const city of ['Abuja', 'Ibadan', 'Lagos', 'Port Harcourt']) citySelect.append(el('option', { value: city, text: city }));
}

function eventCard(event, index) {
  const card = el('article', { className: 'event-card event-card-' + ((index % 3) + 1) });
  const image = el('img', { className: 'event-card-image', src: event.imageUrl, alt: event.title + ' event image' });
  image.addEventListener('error', () => {
    image.removeAttribute('src');
    image.classList.add('image-fallback');
  });
  const date = new Date(event.date);
  const dateBlock = el('div', { className: 'event-date-block' }, [
    el('strong', { text: date.toLocaleDateString('en-NG', { day: '2-digit', timeZone: 'Africa/Lagos' }) }),
    el('span', { text: date.toLocaleDateString('en-NG', { month: 'short', timeZone: 'Africa/Lagos' }) }),
  ]);
  const body = el('div', { className: 'event-card-body' }, [
    el('div', { className: 'event-card-topline' }, [el('span', { className: 'tag', text: event.category }), dateBlock]),
    el('h3', { text: event.title }),
    el('p', { className: 'card-location', text: event.venue + ' · ' + event.city }),
    el('div', { className: 'event-card-footer' }, [
      el('span', { className: event.available === 0 ? 'availability sold-out' : 'availability', text: event.available === 0 ? 'Sold out' : event.available + ' seats left' }),
      el('span', { className: 'card-price', text: event.startingPriceCents === null ? 'Free' : 'From ' + formatCents(event.startingPriceCents) }),
    ]),
  ]);
  const link = el('a', { className: 'card-link', href: '/event.html?id=' + encodeURIComponent(event.id), 'aria-label': 'View ' + event.title }, [image, body]);
  card.append(link);
  return card;
}

async function renderEvents() {
  const formData = new FormData(filterForm);
  const options = Object.fromEntries(formData.entries());
  options.onlyAvailable = formData.has('onlyAvailable');
  eventList.replaceChildren(el('div', { className: 'loading-state', text: 'Finding your next good plan…' }));
  emptyState.hidden = true;
  try {
    const events = await listEvents(options);
    eventList.replaceChildren(...events.map(eventCard));
    resultCount.textContent = events.length + ' ' + (events.length === 1 ? 'event' : 'events');
    emptyState.hidden = events.length !== 0;
  } catch (error) {
    eventList.replaceChildren(el('div', { className: 'error-state', text: error.message }));
    resultCount.textContent = '';
  }
}

populateCities();
filterForm.addEventListener('input', renderEvents);
filterForm.addEventListener('change', renderEvents);
document.querySelector('#reset-filters').addEventListener('click', () => { filterForm.reset(); renderEvents(); });
document.querySelector('#empty-reset').addEventListener('click', () => { filterForm.reset(); renderEvents(); });
renderEvents();
