import { detectPackage } from './detect';
import { tierPalette, trendArrow } from './metrics';
import type { RiskPayload, RiskResponse } from './types';

const BADGE_ID = 'openlens-badge-host';
const POPOVER_ID = 'openlens-popover-host';
const INDEXING_POLL_MS = 4000;
const MAX_INDEXING_POLLS = 15;

const BADGE_CSS = `
  :host { all: initial; }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 280px;
    box-sizing: border-box;
    margin: 0;
    padding: 3px 10px 3px 6px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: #09090b;
    color: #fafafa;
    font: 600 12px/1.2 ui-sans-serif, system-ui, -apple-system, sans-serif;
    white-space: nowrap;
    overflow: hidden;
    cursor: pointer;
    vertical-align: middle;
    box-shadow: 0 1px 2px rgba(0,0,0,0.35);
  }
  .pill:focus-visible { outline: 2px solid #3b82f6; outline-offset: 2px; }
  .shield { display: inline-flex; flex: 0 0 auto; }
  .name {
    min-width: 0;
    max-width: 120px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 600;
    color: #e4e4e7;
  }
  .score, .tier, .trend { flex: 0 0 auto; }
  .muted { color: #a1a1aa; border-color: #3f3f46; }
  .indexing { color: #93c5fd; border-color: rgba(59,130,246,0.45); background: rgba(59,130,246,0.12); }
`;

const POPOVER_CSS = `
  :host { all: initial; }
  .card {
    width: 320px;
    max-width: calc(100vw - 16px);
    box-sizing: border-box;
    background: #09090b;
    color: #fafafa;
    border: 1px solid #27272a;
    border-radius: 14px;
    box-shadow: 0 16px 48px rgba(0,0,0,0.45);
    padding: 14px;
    font: 13px/1.45 ui-sans-serif, system-ui, -apple-system, sans-serif;
  }
  .top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .pkg {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    max-width: 220px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .reg {
    color: #93c5fd;
    background: rgba(59,130,246,0.12);
    border-radius: 999px;
    padding: 2px 8px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .scoreline { display: flex; align-items: baseline; gap: 8px; margin-top: 10px; }
  .big { font-size: 32px; font-weight: 800; letter-spacing: -0.04em; }
  .denom { color: #a1a1aa; font-size: 14px; font-weight: 600; }
  .tier { font-size: 13px; font-weight: 700; margin-top: 2px; }
  .rows { margin: 12px 0; display: grid; gap: 6px; color: #e4e4e7; }
  .rows div { font-size: 12px; }
  .label { color: #a1a1aa; font-size: 10px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; margin-top: 4px; }
  .spark { margin-top: 4px; }
  .actions { display: grid; gap: 8px; margin-top: 12px; }
  a.dash {
    display: block;
    background: #3b82f6;
    color: white;
    text-decoration: none;
    text-align: center;
    font-weight: 700;
    border-radius: 10px;
    padding: 9px 12px;
  }
  a.dash:hover { background: #2563eb; }
  button.watch {
    width: 100%;
    border: 1px solid #3f3f46;
    background: #18181b;
    color: #fafafa;
    border-radius: 10px;
    padding: 7px 12px;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  button.watch.active {
    border-color: rgba(59,130,246,0.6);
    background: rgba(59,130,246,0.14);
    color: #93c5fd;
  }
  button.watch:hover { background: #27272a; }
  .foot {
    margin-top: 10px;
    color: #a1a1aa;
    font-size: 11px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .dot { width: 7px; height: 7px; border-radius: 99px; background: #10b981; display: inline-block; }
  .dot.offline { background: #fb7185; }
  .dot.indexing { background: #3b82f6; }
  .error { color: #fecdd3; font-size: 12px; margin-top: 8px; line-height: 1.45; }
  .info { color: #bfdbfe; font-size: 12px; margin-top: 8px; line-height: 1.45; }
`;

const SHIELD_SVG = `<svg class="shield" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.2 19 5v6.2c0 4.7-2.9 7.9-7 9.1-4.1-1.2-7-4.4-7-9.1V5l7-2.8z"/><path fill="#09090b" d="m12 7 3.1 1.2v2.6c0 2-1.3 3.4-3.1 4-1.8-.6-3.1-2-3.1-4V8.2L12 7z"/></svg>`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sparkline(scores: number[], color: string): string {
  if (!scores.length) {
    return `<div style="font-size:11px;color:#71717a;padding:8px 0;">No historical snapshots recorded yet.</div>`;
  }
  const width = 288;
  const height = 56;
  const pad = 6;
  const points = scores.map((score, index) => {
    const x = scores.length === 1 ? width / 2 : pad + (index / (scores.length - 1)) * (width - pad * 2);
    const clamped = Math.max(0, Math.min(100, score));
    const y = pad + (1 - clamped / 100) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const first = points[0];
  const area = `${first[0].toFixed(1)},${height - pad} ${line} ${last[0].toFixed(1)},${height - pad}`;
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" width="100%" height="56" role="img" aria-label="Six month score trend"><polygon points="${area}" fill="${color}" opacity="0.18"></polygon><polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></polyline><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="${color}"></circle></svg>`;
}

function patchLabel(payload: RiskPayload): string {
  if (payload.advisoryCount === 0) return 'n/a';
  if (payload.avgPatchDays === null) return 'unpatched';
  return `${payload.avgPatchDays}d`;
}

let badgeHost: HTMLElement | null = null;
let popHost: HTMLElement | null = null;
let badgeShadow: ShadowRoot | null = null;
let popShadow: ShadowRoot | null = null;
let requestToken = 0;
let open = false;
let current: RiskResponse | null = null;
let pollTimer = 0;
let indexingTimer = 0;
let indexingAttempts = 0;

function clearIndexingTimer(): void {
  window.clearTimeout(indexingTimer);
  indexingTimer = 0;
}

function teardown(): void {
  clearIndexingTimer();
  indexingAttempts = 0;
  badgeHost?.remove();
  popHost?.remove();
  badgeHost = null;
  popHost = null;
  badgeShadow = null;
  popShadow = null;
  open = false;
  current = null;
}

function findAnchor(registry: string): Element | null {
  if (registry === 'github') {
    return document.querySelector('#repository-container-header h1')
      || document.querySelector('h1 strong[itemprop="name"]')
      || document.querySelector('[itemprop="name"]')
      || document.querySelector('main h1')
      || document.querySelector('h1');
  }
  if (registry === 'npm') {
    return document.querySelector('main h1')
      || document.querySelector('#top h1')
      || document.querySelector('h1');
  }
  return document.querySelector('h1.package-header__name')
    || document.querySelector('.package-header__name')
    || document.querySelector('main h1')
    || document.querySelector('h1');
}

function placeHost(anchor: Element, host: HTMLElement): void {
  if (anchor.tagName === 'A') {
    anchor.insertAdjacentElement('afterend', host);
    return;
  }
  const link = anchor.querySelector(':scope > a, :scope > strong > a');
  if (link) {
    link.insertAdjacentElement('afterend', host);
    return;
  }
  anchor.appendChild(host);
}

function ensureHosts(anchor: Element, key: string): void {
  if (!badgeHost || !badgeHost.isConnected || !popHost) {
    teardown();
    badgeHost = document.createElement('span');
    badgeHost.id = BADGE_ID;
    badgeHost.style.cssText = 'display:inline-flex;align-items:center;vertical-align:middle;margin-left:8px;max-width:280px;position:relative;';
    badgeShadow = badgeHost.attachShadow({ mode: 'open' });
    popHost = document.createElement('div');
    popHost.id = POPOVER_ID;
    popHost.style.cssText = 'position:fixed;z-index:2147483647;display:none;top:0;left:0;';
    popShadow = popHost.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(popHost);
    placeHost(anchor, badgeHost);
  } else if (badgeHost.dataset.key !== key) {
    placeHost(anchor, badgeHost);
  }
  badgeHost.dataset.key = key;
}

function positionPopover(): void {
  if (!badgeHost || !popHost || !open) return;
  const rect = badgeHost.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 16);
  let left = rect.left;
  if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
  const estimatedHeight = 380;
  let top = rect.bottom + 8;
  if (top + estimatedHeight > window.innerHeight && rect.top > estimatedHeight) {
    top = Math.max(8, rect.top - estimatedHeight - 8);
  }
  popHost.style.width = `${width}px`;
  popHost.style.left = `${Math.max(8, left)}px`;
  popHost.style.top = `${top}px`;
}

function setOpen(next: boolean): void {
  open = next;
  if (!popHost) return;
  popHost.style.display = open ? 'block' : 'none';
  const button = badgeShadow?.querySelector('button');
  if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) positionPopover();
}

function bindWatchButton(payload: RiskPayload): void {
  const watchBtn = popShadow?.querySelector<HTMLButtonElement>('#openlens-watch-btn');
  watchBtn?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    watchBtn.disabled = true;
    watchBtn.textContent = 'Updating...';
    chrome.runtime.sendMessage(
      { type: 'TOGGLE_WATCHLIST', packageId: payload.packageId, watched: payload.watched },
      (res: { ok?: boolean; watched?: boolean; error?: string } | undefined) => {
        if (res?.ok && current && current.ok) {
          current = { ...current, watched: Boolean(res.watched) };
          paint();
          return;
        }
        watchBtn.disabled = false;
        watchBtn.textContent = res?.error || 'Sign in via popup to watch';
      },
    );
  });
}

function paint(): void {
  if (!badgeShadow || !popShadow || !badgeHost) return;
  const response = current;
  if (!response) {
    badgeShadow.innerHTML = `<style>${BADGE_CSS}</style><button class="pill muted" type="button" aria-expanded="false" title="OpenLens is checking package risk">${SHIELD_SVG}<span class="name">OpenLens</span><span>…</span></button>`;
    popShadow.innerHTML = '';
    bindBadge();
    return;
  }

  if (!response.ok) {
    const isIndexing = response.kind === 'indexing';
    const isNotFound = response.kind === 'not_found';
    const pillLabel = isIndexing ? 'Analyzing repo...' : isNotFound ? 'Not Indexed' : 'Offline';
    const pillClass = isIndexing ? 'pill indexing' : 'pill muted';
    const msgClass = isIndexing ? 'info' : 'error';
    const dotClass = isIndexing ? 'dot indexing' : 'dot offline';

    badgeShadow.innerHTML = `<style>${BADGE_CSS}</style><button class="${pillClass}" type="button" aria-expanded="${open ? 'true' : 'false'}" title="OpenLens: ${escapeHtml(pillLabel)}">${SHIELD_SVG}<span class="name">OpenLens</span><span>${escapeHtml(pillLabel)}</span></button>`;
    popShadow.innerHTML = `<style>${POPOVER_CSS}</style><div class="card"><div class="top"><h2 class="pkg">${escapeHtml(response.name)}</h2><span class="reg">${escapeHtml(response.registry)}</span></div><p class="${msgClass}">${escapeHtml(response.message)}</p>${response.dashboardUrl ? `<div class="actions"><a class="dash" href="${escapeHtml(response.dashboardUrl)}" target="_blank" rel="noopener noreferrer">View Full Analysis on OpenLens →</a></div>` : ''}<div class="foot"><span class="${dotClass}"></span>OpenLens · ${escapeHtml(pillLabel)}</div></div>`;
    bindBadge();
    if (open) positionPopover();
    return;
  }

  const palette = tierPalette(response.score);
  const arrow = trendArrow(response.trend);
  const scoreDisplay = response.score !== null ? `${response.score}/100` : 'Unscored';
  const busDisplay = response.busFactor !== null ? `${response.busFactor}` : 'N/A';
  const topPctDisplay = response.topMaintainerPct !== null ? `${response.topMaintainerPct}%` : 'N/A';
  const treeDisplay = response.treeScore !== null ? `${response.treeScore}/100` : 'N/A';

  badgeShadow.innerHTML = `<style>${BADGE_CSS}</style><button class="pill" type="button" aria-expanded="${open ? 'true' : 'false'}" title="OpenLens health score for ${escapeHtml(response.name)}" style="color:${palette.fg};background:${palette.bg};border-color:${palette.border}">${SHIELD_SVG}<span class="name">${escapeHtml(response.name)}</span><span class="score">${escapeHtml(scoreDisplay)}</span><span class="tier">${escapeHtml(response.tier)}</span><span class="trend" title="30 day trend">${arrow}</span></button>`;

  popShadow.innerHTML = `<style>${POPOVER_CSS}</style><div class="card"><div class="top"><h2 class="pkg">${escapeHtml(response.name)}</h2><span class="reg">${escapeHtml(response.registry)}</span></div><div class="scoreline"><span class="big" style="color:${palette.fg}">${response.score !== null ? response.score : '—'}</span><span class="denom">${response.score !== null ? '/100' : ''}</span></div><div class="tier" style="color:${palette.fg}">${escapeHtml(response.tier)}</div><div class="rows"><div>Bus factor: ${busDisplay} · Top maintainer: ${topPctDisplay}</div><div>Advisories: ${response.advisoryCount} · Avg patch response: ${patchLabel(response)}</div><div>Tree risk: ${treeDisplay}</div></div><div class="label">6-month score trend</div>${sparkline(response.history, palette.fg)}<div class="actions">${response.authenticated ? `<button id="openlens-watch-btn" class="watch${response.watched ? ' active' : ''}" type="button">${response.watched ? '★ Watching in OpenLens' : '☆ Watch in OpenLens'}</button>` : ''}<a class="dash" href="${escapeHtml(response.dashboardUrl)}" target="_blank" rel="noopener noreferrer">View Full Analysis on OpenLens →</a></div><div class="foot"><span class="dot"></span>OpenLens · Live API</div></div>`;

  bindBadge();
  if (response.authenticated) bindWatchButton(response);
  if (open) positionPopover();
}

function bindBadge(): void {
  const button = badgeShadow?.querySelector('button');
  button?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(!open);
  });
}

function isInsideExtension(event: Event): boolean {
  const path = event.composedPath();
  return path.includes(badgeHost as EventTarget) || path.includes(popHost as EventTarget);
}

function requestPackageRisk(registry: 'npm' | 'pypi' | 'github', name: string, key: string, bypassCache = false): void {
  const token = ++requestToken;
  chrome.runtime.sendMessage(
    { type: 'GET_RISK', registry, name, bypassCache },
    (response: RiskResponse | undefined) => {
      if (token !== requestToken) return;
      if (!badgeHost || badgeHost.dataset.key !== key) return;
      if (chrome.runtime.lastError || !response) {
        current = {
          ok: false,
          kind: 'offline',
          source: 'Live API',
          registry,
          name,
          message: chrome.runtime.lastError?.message || 'OpenLens background worker is unavailable.',
          dashboardUrl: '',
        };
      } else {
        current = response;
      }
      badgeHost.dataset.state = 'ready';
      paint();

      if (!current.ok && current.kind === 'indexing' && indexingAttempts < MAX_INDEXING_POLLS) {
        indexingAttempts += 1;
        clearIndexingTimer();
        indexingTimer = window.setTimeout(() => {
          requestPackageRisk(registry, name, key, true);
        }, INDEXING_POLL_MS);
      }
    },
  );
}

function sync(): void {
  const detected = detectPackage(location.href);
  if (!detected) {
    requestToken += 1;
    teardown();
    return;
  }

  const key = `${detected.registry}:${detected.name}`;
  if (badgeHost?.dataset.key && badgeHost.dataset.key !== key) {
    teardown();
  }
  const anchor = findAnchor(detected.registry);
  if (!anchor) return;

  if (
    badgeHost?.isConnected &&
    badgeHost.dataset.key === key &&
    (badgeHost.dataset.state === 'ready' || badgeHost.dataset.state === 'loading')
  ) {
    return;
  }

  ensureHosts(anchor, key);
  if (!badgeHost) return;
  badgeHost.dataset.state = 'loading';
  current = null;
  open = false;
  indexingAttempts = 0;
  clearIndexingTimer();
  setOpen(false);
  paint();

  requestPackageRisk(detected.registry, detected.name, key);
}

function schedule(): void {
  window.clearTimeout(pollTimer);
  pollTimer = window.setTimeout(sync, 200);
}

function forceRefresh(): void {
  requestToken += 1;
  teardown();
  sync();
}

function hookNavigation(): void {
  const flag = '__openLensNavHooked';
  const marker = window as unknown as Record<string, boolean>;
  if (marker[flag]) return;
  marker[flag] = true;

  const originalPush = history.pushState.bind(history);
  const originalReplace = history.replaceState.bind(history);
  history.pushState = ((...args: Parameters<History['pushState']>) => {
    const result = originalPush(...args);
    schedule();
    return result;
  }) as History['pushState'];
  history.replaceState = ((...args: Parameters<History['replaceState']>) => {
    const result = originalReplace(...args);
    schedule();
    return result;
  }) as History['replaceState'];

  window.addEventListener('popstate', schedule);
  document.addEventListener('turbo:load', schedule);
}

function start(): void {
  hookNavigation();
  const observer = new MutationObserver((mutations) => {
    const onlyOurs = mutations.every((mutation) => {
      const node = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      return !!node?.closest(`#${BADGE_ID}, #${POPOVER_ID}`);
    });
    if (!onlyOurs) schedule();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.setInterval(() => {
    const key = badgeHost?.dataset.key ?? '';
    const detected = detectPackage(location.href);
    const next = detected ? `${detected.registry}:${detected.name}` : '';
    if (key !== next || (detected && !badgeHost?.isConnected)) schedule();
  }, 1000);

  document.addEventListener('click', (event) => {
    if (!open) return;
    if (isInsideExtension(event)) return;
    setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });
  window.addEventListener('scroll', () => { if (open) positionPopover(); }, true);
  window.addEventListener('resize', () => { if (open) positionPopover(); });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync') {
      forceRefresh();
      return;
    }
    if (area === 'local') {
      const removed = Object.values(changes).some((change) => change.newValue === undefined);
      if (removed) forceRefresh();
    }
  });

  sync();
}

start();
