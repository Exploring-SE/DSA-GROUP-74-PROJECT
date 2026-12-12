import { checkInTicket, listEvents, me } from '../api.js';
import { el } from '../ui.js';

const form = document.querySelector('#checkin-form');
const status = document.querySelector('#checkin-status');
const picker = document.querySelector('#event-picker');
const eventId = document.querySelector('#event-id');
const token = document.querySelector('#ticket-token');
const submit = form.querySelector('button');

picker.addEventListener('change', () => {
  eventId.value = picker.value;
  token.focus();
});
eventId.addEventListener('input', () => { picker.value = eventId.value; });

function displayTime(value) {
  return value ? new Date(value).toLocaleString() : 'Time unavailable for this older booking';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  status.textContent = 'Checking ticket…';
  try {
    const result = await checkInTicket({ eventId: eventId.value.trim(), token: token.value.trim() });
    status.textContent = `Admitted. Checked in at ${displayTime(result.checkedInAt)}.`;
  } catch (error) {
    if (error.code === 'DUPLICATE') {
      status.textContent = `Duplicate ticket. Original check-in: ${displayTime(error.checkedInAt)}.`;
    } else if (error.status === 401 || error.status === 403) {
      status.textContent = 'Sign in with an authorized staff account.';
      form.hidden = true;
    } else if (error.status === 429) {
      status.textContent = `Too many scans. Try again in ${error.retryAfter ?? 'a few'} seconds.`;
    } else {
      status.textContent = error.status && error.status < 500
        ? error.message
        : 'Check-in could not be confirmed. Submit the same token to check whether it was used.';
    }
  } finally {
    submit.disabled = false;
    token.select();
  }
});

async function initialize() {
  try {
    const user = await me();
    if (user.role !== 'staff') {
      status.textContent = 'Check-in is available to staff only.';
      return;
    }
  } catch (error) {
    status.textContent = error.status === 401
      ? 'Sign in with an authorized staff account.'
      : 'Could not verify your staff session. Reload to try again.';
    return;
  }
  form.hidden = false;
  try {
    for (const event of await listEvents()) {
      picker.append(el('option', { text: event.title, value: event.id }));
    }
    status.textContent = 'Select an event to start checking tickets.';
  } catch {
    status.textContent = 'Event list unavailable. Enter the event ID to continue.';
  }
}

initialize();
