import { clearSession, getSessionUser } from './session.js';

function createLink(label, href, target) {
  const link = document.createElement('a');
  link.href = target ? `${href}?section=${encodeURIComponent(target)}` : href;
  link.textContent = label;
  if (target) link.dataset.scrollTarget = target;
  return link;
}

function scrollToSection(target, smooth = true) {
  const section = document.getElementById(target);
  if (!section) return false;
  history.replaceState(null, '', '/');
  section.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' });
  return true;
}

function scrollToRequestedSection() {
  const target = new URLSearchParams(window.location.search).get('section');
  if (window.location.pathname === '/' && target) {
    const scroll = () => scrollToSection(target, false);
    requestAnimationFrame(scroll);
    window.setTimeout(scroll, 0);
  }
}

export function initializeNavigation() {
  const navigation = document.querySelector('[data-site-nav]');
  const account = document.querySelector('[data-site-account]');
  if (!navigation || !account) return;

  navigation.replaceChildren(
    createLink('Discover', '/', 'discover'),
    createLink('How it works', '/', 'how-it-works'),
  );

  const user = getSessionUser();
  if (user?.role === 'attendee') navigation.append(createLink('My tickets', '/tickets.html'));
  if (user?.role === 'organizer') navigation.append(createLink('Organizer dashboard', '/organizer.html'));

  if (user?.role === 'staff') navigation.append(createLink('Check-in', '/checkin.html'));

  account.replaceChildren();
  if (!user) {
    account.append(createLink('Sign in', '/login.html'));
    return;
  }

  const identity = document.createElement('span');
  identity.className = 'account-identity';
  identity.textContent = user.email ?? user.role;

  const logout = document.createElement('button');
  logout.type = 'button';
  logout.className = 'nav-button';
  logout.textContent = 'Log out';
  logout.addEventListener('click', () => {
    clearSession();
    window.location.href = '/';
  });
  account.append(identity, logout);
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('[data-scroll-target]');
  if (!link || window.location.pathname !== '/') return;
  if (scrollToSection(link.dataset.scrollTarget)) event.preventDefault();
});

initializeNavigation();
scrollToRequestedSection();
