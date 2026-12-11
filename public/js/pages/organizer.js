import { addTier, createEvent, publishEvent, unpublishEvent } from '../api.js';
import { getSessionUser, getToken } from '../session.js';
const status = document.querySelector('#status');
const actions = document.querySelector('#actions');
if (!getToken() || getSessionUser()?.role !== 'organizer') { window.location.href = '/login.html'; }
function show(message) { status.textContent = message; }
document.querySelector('#event-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try { const created = await createEvent(Object.fromEntries(new FormData(event.currentTarget))); show(`Created event ${created.id}.`); document.querySelector('[name=eventId]').value = created.id; } catch (error) { show(error.message); }
});
document.querySelector('#tier-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try { const tier = await addTier(data.eventId, { name: data.name, priceCents: Number(data.priceCents), capacity: Number(data.capacity) }); show(`Added tier ${tier.id}.`); const publish = document.createElement('button'); publish.className = 'button button-accent'; publish.textContent = 'Publish event'; publish.onclick = async () => { await publishEvent(data.eventId); show('Event published.'); }; const unpublish = document.createElement('button'); unpublish.className = 'button button-quiet'; unpublish.textContent = 'Unpublish event'; unpublish.onclick = async () => { await unpublishEvent(data.eventId); show('Event unpublished.'); }; actions.replaceChildren(publish, unpublish); } catch (error) { show(error.message); }
});
