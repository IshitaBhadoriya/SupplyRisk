import {
  asNumber,
  avgPatchDays,
  clampScore,
  dashboardUrl,
  maintainerStats,
  riskTier,
  seriesFromHistory,
} from './metrics';
import {
  DEFAULT_SETTINGS,
  type AdvisoryStat,
  type ContributorStat,
  type ErrorKind,
  type HistoryPoint,
  type IngestionSourceRecord,
  type Registry,
  type RiskResponse,
  type Settings,
} from './types';

const CACHE_TTL_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;

interface CacheEntry {
  savedAt: number;
  payload: RiskResponse;
}

function isRegistry(value: unknown): value is Registry {
  return value === 'npm' || value === 'pypi' || value === 'github';
}

function normalizeBase(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return (text || fallback).replace(/\/+$/, '');
}

function loadSettings(): Promise<Settings> {
  return new Promise((resolve) => {
    chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
      resolve({
        apiBaseUrl: normalizeBase(items.apiBaseUrl, DEFAULT_SETTINGS.apiBaseUrl),
        dashboardBaseUrl: normalizeBase(items.dashboardBaseUrl, DEFAULT_SETTINGS.dashboardBaseUrl),
        authToken: typeof items.authToken === 'string' ? items.authToken.trim() : '',
        userEmail: typeof items.userEmail === 'string' ? items.userEmail.trim() : '',
      });
    });
  });
}

function saveSettings(partial: Partial<Settings>): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.sync.set(partial, () => resolve());
  });
}

function cacheKey(settings: Settings, registry: Registry, name: string): string {
  return `${settings.apiBaseUrl}:${settings.authToken ? 'auth' : 'anon'}:${registry}:${name}`;
}

function readCache(key: string): Promise<RiskResponse | null> {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (items) => {
      const entry = items[key] as CacheEntry | undefined;
      if (!entry || typeof entry.savedAt !== 'number' || !entry.payload) {
        resolve(null);
        return;
      }
      if (Date.now() - entry.savedAt > CACHE_TTL_MS) {
        resolve(null);
        return;
      }
      resolve(entry.payload);
    });
  });
}

function writeCache(key: string, payload: RiskResponse): Promise<void> {
  const entry: CacheEntry = { savedAt: Date.now(), payload };
  return new Promise((resolve) => {
    chrome.storage.local.set({ [key]: entry }, () => resolve());
  });
}

type FetchOutcome =
  | { kind: 'ok'; status: number; data: unknown }
  | { kind: 'http'; status: number; detail: string; data: unknown }
  | { kind: 'offline' }
  | { kind: 'nonjson'; status: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractDetail(data: unknown, fallback: string): string {
  if (isRecord(data) && typeof data.detail === 'string') return data.detail;
  return fallback;
}

async function fetchJson(
  url: string,
  options?: { method?: string; body?: unknown; authToken?: string },
): Promise<FetchOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options?.authToken) {
      headers.Authorization = `Bearer ${options.authToken}`;
    }
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(url, {
      method: options?.method ?? 'GET',
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return { kind: 'nonjson', status: response.status };
    }
    const data: unknown = await response.json();
    if (!response.ok) {
      return {
        kind: 'http',
        status: response.status,
        detail: extractDetail(data, `HTTP ${response.status}`),
        data,
      };
    }
    return { kind: 'ok', status: response.status, data };
  } catch {
    return { kind: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

interface PackageRecord {
  id: number;
  registry: Registry;
  name: string;
  repo_url: string | null;
  current_score: number | null;
  last_scored_at: string | null;
}

function parsePackageList(data: unknown): PackageRecord[] {
  const rows = isRecord(data) && Array.isArray(data.items) ? data.items : [];
  const items: PackageRecord[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const id = asNumber(row.id);
    if (id === null || !Number.isInteger(id)) continue;
    if (!isRegistry(row.registry) || typeof row.name !== 'string') continue;
    items.push({
      id,
      registry: row.registry,
      name: row.name,
      repo_url: typeof row.repo_url === 'string' ? row.repo_url : null,
      current_score: asNumber(row.current_score),
      last_scored_at: typeof row.last_scored_at === 'string' ? row.last_scored_at : null,
    });
  }
  return items;
}

function extractGithubSlugFromUrl(repoUrl: string | null): string | null {
  if (!repoUrl) return null;
  const match = repoUrl.match(/github\.com\/([^/\s]+\/[^/\s?#]+)/i);
  if (!match) return null;
  return match[1].replace(/\.git$/i, '').toLowerCase();
}

function parseHistory(data: unknown): HistoryPoint[] {
  const rows = isRecord(data) && Array.isArray(data.history) ? data.history : [];
  const points: HistoryPoint[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const score = asNumber(row.score);
    const scoredAt = typeof row.scored_at === 'string' ? row.scored_at : '';
    if (score === null || !scoredAt) continue;
    points.push({
      score,
      scored_at: scoredAt,
      bus_factor: asNumber(row.bus_factor),
    });
  }
  return points;
}

function parseContributors(data: unknown): ContributorStat[] {
  const rows = isRecord(data) && Array.isArray(data.contributors) ? data.contributors : [];
  const contributors: ContributorStat[] = [];
  for (const row of rows) {
    if (!isRecord(row) || typeof row.username !== 'string') continue;
    contributors.push({
      username: row.username,
      commit_count: asNumber(row.commit_count) ?? 0,
    });
  }
  return contributors;
}

function parseAdvisories(data: unknown): AdvisoryStat[] {
  const rows = isRecord(data) && Array.isArray(data.advisories) ? data.advisories : [];
  const advisories: AdvisoryStat[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    advisories.push({
      severity: typeof row.severity === 'string' ? row.severity : null,
      published_at: typeof row.published_at === 'string' ? row.published_at : null,
      patched_at: typeof row.patched_at === 'string' ? row.patched_at : null,
    });
  }
  return advisories;
}

function parseIngestion(data: unknown): IngestionSourceRecord[] {
  const rows = isRecord(data) && Array.isArray(data.ingestion_status) ? data.ingestion_status : [];
  const records: IngestionSourceRecord[] = [];
  for (const row of rows) {
    if (!isRecord(row) || typeof row.source !== 'string' || typeof row.status !== 'string') continue;
    records.push({
      source: row.source,
      status: row.status,
      records_found: asNumber(row.records_found) ?? 0,
      error_message: typeof row.error_message === 'string' ? row.error_message : null,
    });
  }
  return records;
}

function parseTreeScore(data: unknown): number | null {
  if (!isRecord(data)) return null;
  const aggregate = asNumber(data.aggregate_score);
  if (aggregate !== null) return clampScore(aggregate);
  const own = asNumber(data.own_score);
  if (own !== null) return clampScore(own);
  return null;
}

function errorResponse(
  kind: ErrorKind,
  registry: Registry,
  name: string,
  settings: Settings,
  message: string,
  packageId?: number,
): RiskResponse {
  return {
    ok: false,
    kind,
    source: 'Live API',
    registry,
    name,
    packageId,
    message,
    dashboardUrl: dashboardUrl(settings.dashboardBaseUrl, registry, name),
  };
}

async function resolvePackage(
  root: string,
  registry: Registry,
  name: string,
): Promise<{ status: 'ok'; pkg: PackageRecord } | { status: 'not_found' } | { status: 'offline' } | { status: 'error'; detail: string }> {
  const primaryUrl = `${root}/packages/?registry=${encodeURIComponent(registry)}&search=${encodeURIComponent(name)}&limit=100`;
  const primary = await fetchJson(primaryUrl);

  if (primary.kind === 'offline' || primary.kind === 'nonjson') {
    return { status: 'offline' };
  }
  if (primary.kind === 'http') {
    if (primary.status >= 502 && primary.status <= 504) return { status: 'offline' };
    return { status: 'error', detail: primary.detail };
  }

  const items = parsePackageList(primary.data);
  const exact = items.find(
    (item) => item.registry === registry && item.name.toLowerCase() === name.toLowerCase(),
  );
  if (exact) return { status: 'ok', pkg: exact };

  if (registry === 'github') {
    const slug = name.toLowerCase();
    const repoPart = slug.split('/')[1] || slug;
    const fallbackUrl = `${root}/packages/?search=${encodeURIComponent(repoPart)}&limit=100`;
    const fallback = await fetchJson(fallbackUrl);
    if (fallback.kind === 'ok') {
      const fallbackItems = parsePackageList(fallback.data);
      const matched = fallbackItems.find((item) => extractGithubSlugFromUrl(item.repo_url) === slug);
      if (matched) return { status: 'ok', pkg: matched };
    }
  }

  return { status: 'not_found' };
}

async function fetchLive(registry: Registry, name: string, settings: Settings): Promise<RiskResponse> {
  const root = settings.apiBaseUrl;
  const resolved = await resolvePackage(root, registry, name);

  if (resolved.status === 'offline') {
    return errorResponse(
      'offline',
      registry,
      name,
      settings,
      'Backend Offline — Start OpenLens API or configure URL in extension popup.',
    );
  }
  if (resolved.status === 'error') {
    return errorResponse('error', registry, name, settings, `API error: ${resolved.detail}`);
  }
  if (resolved.status === 'not_found') {
    return errorResponse(
      'not_found',
      registry,
      name,
      settings,
      `“${name}” (${registry}) is not indexed in the OpenLens backend yet. Run the backend crawler/ingestion worker to index it.`,
    );
  }

  const pkg = resolved.pkg;
  const packageId = pkg.id;

  const [scoreRaw, historyRaw, contributorsRaw, advisoriesRaw, ingestionRaw, treeRaw, watchlistRaw] =
    await Promise.all([
      fetchJson(`${root}/packages/${packageId}/score`),
      fetchJson(`${root}/packages/${packageId}/history`),
      fetchJson(`${root}/packages/${packageId}/contributors`),
      fetchJson(`${root}/packages/${packageId}/advisories`),
      fetchJson(`${root}/ingestion/packages/${packageId}`),
      fetchJson(`${root}/packages/${packageId}/tree-risk`),
      settings.authToken
        ? fetchJson(`${root}/watchlists/`, { authToken: settings.authToken })
        : Promise.resolve(null),
    ]);

  const ingestion = ingestionRaw.kind === 'ok' ? parseIngestion(ingestionRaw.data) : [];
  const isIndexing = ingestion.some((s) => s.status === 'pending' || s.status === 'running');

  let liveHealthScore: number | null = pkg.current_score !== null ? clampScore(pkg.current_score) : null;
  let scoringStatus: string | null = null;
  let dataCoveragePct: number | null = null;
  let busTopPctFromScore: number | null = null;
  let busTotalFromScore: number | null = null;

  if (scoreRaw.kind === 'ok' && isRecord(scoreRaw.data)) {
    const hs = asNumber(scoreRaw.data.health_score);
    if (hs !== null) liveHealthScore = clampScore(hs);
    scoringStatus = typeof scoreRaw.data.scoring_status === 'string' ? scoreRaw.data.scoring_status : null;
    dataCoveragePct = asNumber(scoreRaw.data.data_coverage_pct);
    if (isRecord(scoreRaw.data.signals) && isRecord(scoreRaw.data.signals.bus_factor)) {
      busTopPctFromScore = asNumber(scoreRaw.data.signals.bus_factor.top_contributor_share_pct);
      busTotalFromScore = asNumber(scoreRaw.data.signals.bus_factor.total_contributors);
    }
  }

  if (isIndexing && liveHealthScore === null) {
    return errorResponse(
      'indexing',
      registry,
      name,
      settings,
      'Analyzing repo — ingestion in progress...',
      packageId,
    );
  }

  const history = historyRaw.kind === 'ok' ? parseHistory(historyRaw.data) : [];
  const contributors = contributorsRaw.kind === 'ok' ? parseContributors(contributorsRaw.data) : [];
  const advisories = advisoriesRaw.kind === 'ok' ? parseAdvisories(advisoriesRaw.data) : [];
  const treeScore = treeRaw.kind === 'ok' ? parseTreeScore(treeRaw.data) : null;

  let watched = false;
  let authenticated = Boolean(settings.authToken);
  if (watchlistRaw) {
    if (watchlistRaw.kind === 'http' && watchlistRaw.status === 401) {
      authenticated = false;
      await saveSettings({ authToken: '', userEmail: '' });
    } else if (watchlistRaw.kind === 'ok' && isRecord(watchlistRaw.data) && Array.isArray(watchlistRaw.data.watchlist)) {
      watched = watchlistRaw.data.watchlist.some(
        (entry) => isRecord(entry) && asNumber(entry.package_id) === packageId,
      );
    }
  }

  const dated = seriesFromHistory(history);
  const maintainers = contributors.length
    ? maintainerStats(contributors)
    : maintainersFromHistory(history);

  const series = dated.series.length
    ? dated.series
    : liveHealthScore !== null
      ? [liveHealthScore]
      : [];

  return {
    ok: true,
    source: 'Live API',
    packageId,
    registry,
    name,
    score: liveHealthScore,
    tier: riskTier(liveHealthScore),
    trend: dated.series.length >= 2 ? dated.trend : 'flat',
    busFactor: maintainers.busFactor ?? (busTotalFromScore !== null ? Math.max(1, Math.round(busTotalFromScore)) : null),
    topMaintainerPct:
      busTopPctFromScore !== null ? Math.round(busTopPctFromScore) : maintainers.topPct,
    advisoryCount: advisories.length,
    avgPatchDays: avgPatchDays(advisories),
    treeScore,
    scoringStatus,
    dataCoveragePct,
    history: series,
    watched,
    authenticated,
    dashboardUrl: dashboardUrl(settings.dashboardBaseUrl, registry, name),
  };
}

function maintainersFromHistory(history: HistoryPoint[]): {
  busFactor: number | null;
  topPct: number | null;
} {
  const newest = [...history].sort((a, b) => Date.parse(b.scored_at) - Date.parse(a.scored_at))[0];
  const share = newest?.bus_factor;
  if (share === null || share === undefined || !Number.isFinite(share)) {
    return { busFactor: null, topPct: null };
  }
  const topPct = clampScore(share);
  const busFactor = topPct >= 50 ? 1 : topPct >= 34 ? 2 : topPct >= 25 ? 3 : 4;
  return { busFactor, topPct };
}

async function getRisk(registry: Registry, name: string, bypassCache = false): Promise<RiskResponse> {
  const settings = await loadSettings();
  const key = cacheKey(settings, registry, name);
  if (!bypassCache) {
    const cached = await readCache(key);
    if (cached && cached.ok) {
      return cached;
    }
  }

  const live = await fetchLive(registry, name, settings);
  if (live.ok) {
    await writeCache(key, live);
  }
  return live;
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const type = isRecord(message) ? message.type : undefined;

  if (type === 'CLEAR_CACHE') {
    chrome.storage.local.clear(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (type === 'CHECK_HEALTH') {
    void loadSettings().then(async (settings) => {
      const outcome = await fetchJson(`${settings.apiBaseUrl}/health`);
      if (outcome.kind === 'ok' && isRecord(outcome.data) && outcome.data.status === 'ok') {
        sendResponse({ connected: true });
      } else {
        sendResponse({ connected: false });
      }
    });
    return true;
  }

  if (type === 'LOGIN') {
    const email = isRecord(message) && typeof message.email === 'string' ? message.email.trim() : '';
    const password = isRecord(message) && typeof message.password === 'string' ? message.password : '';
    void loadSettings().then(async (settings) => {
      const outcome = await fetchJson(`${settings.apiBaseUrl}/auth/login`, {
        method: 'POST',
        body: { email, password },
      });
      if (outcome.kind === 'ok' && isRecord(outcome.data) && typeof outcome.data.access_token === 'string') {
        await saveSettings({ authToken: outcome.data.access_token, userEmail: email });
        chrome.storage.local.clear(() => {
          sendResponse({ ok: true, email });
        });
        return;
      }
      if (outcome.kind === 'http') {
        sendResponse({ ok: false, error: outcome.detail });
        return;
      }
      sendResponse({ ok: false, error: 'Backend API is offline or unreachable.' });
    });
    return true;
  }

  if (type === 'LOGOUT') {
    void saveSettings({ authToken: '', userEmail: '' }).then(() => {
      chrome.storage.local.clear(() => {
        sendResponse({ ok: true });
      });
    });
    return true;
  }

  if (type === 'TOGGLE_WATCHLIST') {
    const packageId = isRecord(message) ? asNumber(message.packageId) : null;
    const watched = isRecord(message) ? Boolean(message.watched) : false;
    void loadSettings().then(async (settings) => {
      if (!settings.authToken || packageId === null) {
        sendResponse({ ok: false, error: 'Sign in via the OpenLens popup to manage your watchlist.' });
        return;
      }
      const outcome = watched
        ? await fetchJson(`${settings.apiBaseUrl}/watchlists/${packageId}`, {
            method: 'DELETE',
            authToken: settings.authToken,
          })
        : await fetchJson(`${settings.apiBaseUrl}/watchlists/`, {
            method: 'POST',
            body: { package_id: packageId },
            authToken: settings.authToken,
          });

      if (outcome.kind === 'ok') {
        chrome.storage.local.clear(() => {
          sendResponse({ ok: true, watched: !watched });
        });
        return;
      }
      if (outcome.kind === 'http') {
        if (outcome.status === 401) {
          await saveSettings({ authToken: '', userEmail: '' });
        }
        sendResponse({ ok: false, error: outcome.detail });
        return;
      }
      sendResponse({ ok: false, error: 'Backend API is offline.' });
    });
    return true;
  }

  if (type === 'GET_RISK') {
    const registry = isRecord(message) ? message.registry : undefined;
    const name = isRecord(message) && typeof message.name === 'string' ? message.name : '';
    const bypassCache = isRecord(message) ? Boolean(message.bypassCache) : false;
    if (!isRegistry(registry) || !name) {
      sendResponse({
        ok: false,
        kind: 'error',
        source: 'Live API',
        registry: 'npm',
        name: name || '',
        message: 'Unrecognized package reference.',
        dashboardUrl: '',
      });
      return true;
    }

    void getRisk(registry, name, bypassCache)
      .then((payload) => sendResponse(payload))
      .catch((error: unknown) => {
        void loadSettings().then((settings) => {
          sendResponse(
            errorResponse(
              'offline',
              registry,
              name,
              settings,
              error instanceof Error ? error.message : 'Unexpected extension error',
            ),
          );
        });
      });
    return true;
  }

  return undefined;
});
