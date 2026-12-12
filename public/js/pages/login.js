import { login, signup } from '../api.js';

const status = document.querySelector('#status');
function show(message) {
  status.textContent = message;
  status.className = 'form-message error';
}
async function submit(form, action) {
  const button = form.querySelector('button[type="submit"]');
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Please wait...';
  try { await action(Object.fromEntries(new FormData(form))); window.location.href = '/'; }
  catch (error) { show(error.message); button.disabled = false; button.textContent = originalText; }
}
document.querySelector('#login-form').addEventListener('submit', (event) => { event.preventDefault(); submit(event.currentTarget, login); });
document.querySelector('#signup-form').addEventListener('submit', (event) => { event.preventDefault(); submit(event.currentTarget, signup); });
