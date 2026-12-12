import { addTier, createEvent, publishEvent, unpublishEvent } from '../api.js';
import { getSessionUser, getToken } from '../session.js';
const status = document.querySelector('#status');
const actions = document.querySelector('#actions');
if (!getToken() || getSessionUser()?.role !== 'organizer') { window.location.href = '/login.html'; }
function show(message, type = '') {
  status.textContent = message;
  status.className = `form-message${type ? ` ${type}` : ''}`;
}
document.querySelector('#event-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  button.disabled = true;
  try { const created = await createEvent(Object.fromEntries(new FormData(form))); show(`Created event ${created.id}.`, 'success'); document.querySelector('[name=eventId]').value = created.id; }
  catch (error) { show(error.message, 'error'); }
  finally { button.disabled = false; }
});
document.querySelector('#tier-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  const data = Object.fromEntries(new FormData(event.currentTarget));
  button.disabled = true;
  try {
    const tier = await addTier(data.eventId, { name: data.name, priceCents: Number(data.priceCents), capacity: Number(data.capacity) });
    show(`Added tier ${tier.id}.`, 'success');
    const publish = document.createElement('button');
    publish.className = 'button button-accent';
    publish.textContent = 'Publish event';
    publish.onclick = async () => {
      publish.disabled = true;
      try { await publishEvent(data.eventId); show('Event published.', 'success'); }
      catch (error) { show(error.message, 'error'); }
      finally { publish.disabled = false; }
    };
    const unpublish = document.createElement('button');
    unpublish.className = 'button button-quiet';
    unpublish.textContent = 'Unpublish event';
    unpublish.onclick = async () => {
      unpublish.disabled = true;
      try { await unpublishEvent(data.eventId); show('Event unpublished.', 'success'); }
      catch (error) { show(error.message, 'error'); }
      finally { unpublish.disabled = false; }
    };
    actions.replaceChildren(publish, unpublish);
  } catch (error) { show(error.message, 'error'); }
  finally { button.disabled = false; }
});
