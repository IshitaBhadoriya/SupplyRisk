import { DEFAULT_SETTINGS, type Settings } from './types';

const apiInput = document.querySelector<HTMLInputElement>('#api-base');
const dashboardInput = document.querySelector<HTMLInputElement>('#dashboard-base');
const saveButton = document.querySelector<HTMLButtonElement>('#save');
const clearButton = document.querySelector<HTMLButtonElement>('#clear-cache');
const status = document.querySelector<HTMLParagraphElement>('#status');
const connBadge = document.querySelector<HTMLSpanElement>('#conn-badge');

const signedInBox = document.querySelector<HTMLDivElement>('#signed-in-box');
const loginBox = document.querySelector<HTMLDivElement>('#login-box');
const userEmailSpan = document.querySelector<HTMLSpanElement>('#user-email');
const authEmailInput = document.querySelector<HTMLInputElement>('#auth-email');
const authPasswordInput = document.querySelector<HTMLInputElement>('#auth-password');
const loginButton = document.querySelector<HTMLButtonElement>('#login-btn');
const logoutButton = document.querySelector<HTMLButtonElement>('#logout-btn');

function showStatus(message: string, ok = true): void {
  if (!status) return;
  status.textContent = message;
  status.style.color = ok ? '#34d399' : '#fb7185';
}

function normalize(value: string, fallback: string): string {
  const trimmed = value.trim();
  return (trimmed || fallback).replace(/\/+$/, '');
}

function renderAuth(email: string, hasToken: boolean): void {
  if (hasToken) {
    signedInBox?.classList.remove('hidden');
    loginBox?.classList.add('hidden');
    if (userEmailSpan) userEmailSpan.textContent = email || 'Signed in';
  } else {
    signedInBox?.classList.add('hidden');
    loginBox?.classList.remove('hidden');
  }
}

function refreshHealth(): void {
  if (connBadge) {
    connBadge.textContent = 'Checking…';
    connBadge.className = 'conn';
  }
  chrome.runtime.sendMessage({ type: 'CHECK_HEALTH' }, (res: { connected?: boolean } | undefined) => {
    if (!connBadge) return;
    if (res?.connected) {
      connBadge.textContent = 'API Connected';
      connBadge.className = 'conn ok';
    } else {
      connBadge.textContent = 'Backend Offline';
      connBadge.className = 'conn off';
    }
  });
}

function apply(settings: Settings): void {
  if (apiInput) apiInput.value = settings.apiBaseUrl;
  if (dashboardInput) dashboardInput.value = settings.dashboardBaseUrl;
  renderAuth(settings.userEmail, Boolean(settings.authToken));
}

chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
  apply({
    apiBaseUrl: typeof items.apiBaseUrl === 'string' && items.apiBaseUrl.trim()
      ? items.apiBaseUrl.replace(/\/+$/, '')
      : DEFAULT_SETTINGS.apiBaseUrl,
    dashboardBaseUrl: typeof items.dashboardBaseUrl === 'string' && items.dashboardBaseUrl.trim()
      ? items.dashboardBaseUrl.replace(/\/+$/, '')
      : DEFAULT_SETTINGS.dashboardBaseUrl,
    authToken: typeof items.authToken === 'string' ? items.authToken : '',
    userEmail: typeof items.userEmail === 'string' ? items.userEmail : '',
  });
  refreshHealth();
});

saveButton?.addEventListener('click', () => {
  const nextUrls = {
    apiBaseUrl: normalize(apiInput?.value ?? '', DEFAULT_SETTINGS.apiBaseUrl),
    dashboardBaseUrl: normalize(dashboardInput?.value ?? '', DEFAULT_SETTINGS.dashboardBaseUrl),
  };
  if (!/^https?:\/\//i.test(nextUrls.apiBaseUrl) || !/^https?:\/\//i.test(nextUrls.dashboardBaseUrl)) {
    showStatus('Use an http(s) URL for both fields.', false);
    return;
  }
  chrome.storage.sync.set(nextUrls, () => {
    if (chrome.runtime.lastError) {
      showStatus(chrome.runtime.lastError.message ?? 'Could not save settings.', false);
      return;
    }
    if (apiInput) apiInput.value = nextUrls.apiBaseUrl;
    if (dashboardInput) dashboardInput.value = nextUrls.dashboardBaseUrl;
    chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' }, () => {
      showStatus('Settings saved');
      refreshHealth();
    });
  });
});

clearButton?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' }, () => {
    if (chrome.runtime.lastError) {
      showStatus(chrome.runtime.lastError.message ?? 'Could not clear cache.', false);
      return;
    }
    showStatus('Cache cleared');
  });
});

loginButton?.addEventListener('click', () => {
  const email = authEmailInput?.value.trim() ?? '';
  const password = authPasswordInput?.value ?? '';
  if (!email || !password) {
    showStatus('Enter both email and password.', false);
    return;
  }
  loginButton.disabled = true;
  chrome.runtime.sendMessage({ type: 'LOGIN', email, password }, (res: { ok?: boolean; email?: string; error?: string } | undefined) => {
    loginButton.disabled = false;
    if (res?.ok) {
      if (authPasswordInput) authPasswordInput.value = '';
      renderAuth(res.email ?? email, true);
      showStatus('Signed in to OpenLens watchlist');
    } else {
      showStatus(res?.error || 'Sign in failed.', false);
    }
  });
});

logoutButton?.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'LOGOUT' }, () => {
    renderAuth('', false);
    showStatus('Signed out');
  });
});

for (const input of [apiInput, dashboardInput]) {
  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveButton?.click();
  });
}
