import { login, signup } from '../api.js';

const status = document.querySelector('#status');
function show(message) { status.textContent = message; }
async function submit(form, action) {
  try { await action(Object.fromEntries(new FormData(form))); window.location.href = '/'; }
  catch (error) { show(error.message); }
}
document.querySelector('#login-form').addEventListener('submit', (event) => { event.preventDefault(); submit(event.currentTarget, login); });
document.querySelector('#signup-form').addEventListener('submit', (event) => { event.preventDefault(); submit(event.currentTarget, signup); });
