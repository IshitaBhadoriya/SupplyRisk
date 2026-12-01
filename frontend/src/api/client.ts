import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import type {
  AdvisoriesResponse,
  ContributorsResponse,
  GlobalIngestionOverview,
  HealthResponse,
  LoginResponse,
  Package,
  PackageIngestionResponse,
  PackageListResponse,
  PackageScoreResponse,
  RegisterResponse,
  Registry,
  ScoreHistoryResponse,
  TreeRisk,
  User,
  WatchlistCreateResponse,
  WatchlistListResponse,
} from '../types/api';

const RAW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').trim();
export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '') || '/api';

const AUTH_TOKEN_KEY = 'openlens_access_token';
const AUTH_CHANGE_EVENT = 'openlens:auth-changed';

export class ApiError extends Error {
  readonly kind: 'offline' | 'http';
  readonly status?: number;
  readonly detail: string;

  constructor(kind: 'offline' | 'http', detail: string, status?: number) {
    super(detail);
    this.name = 'ApiError';
    this.kind = kind;
    this.detail = detail;
    this.status = status;
  }
}

export function isOfflineError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === 'offline';
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function onAuthChange(callback: () => void): () => void {
  window.addEventListener(AUTH_CHANGE_EVENT, callback);
  return () => window.removeEventListener(AUTH_CHANGE_EVENT, callback);
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

const http = axios.create({
  timeout: 10000,
  headers: {
    Accept: 'application/json',
  },
});

http.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function extractDetail(data: unknown, fallback: string): string {
  if (typeof data === 'object' && data !== null && 'detail' in data) {
    const detail = (data as { detail?: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0];
      if (typeof first === 'object' && first !== null && 'msg' in first) {
        return String((first as { msg: unknown }).msg);
      }
    }
  }
  return fallback;
}

async function requestJson<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const response = await http.request<T>({
      ...config,
      url: buildUrl(config.url || '/'),
    });
    const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
    if (typeof response.data === 'string' || (contentType && !contentType.includes('application/json'))) {
      throw new ApiError('offline', 'Backend returned non-JSON response (API proxy may not be running).');
    }
    return response.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const axiosErr = err as AxiosError;
    if (!axiosErr.response) {
      throw new ApiError(
        'offline',
        `Unable to reach the OpenLens API at ${API_BASE_URL}. Make sure the backend server is running.`
      );
    }
    const status = axiosErr.response.status;
    if (status >= 502 && status <= 504) {
      throw new ApiError(
        'offline',
        `OpenLens API gateway error (HTTP ${status}). Backend service may be starting or offline.`,
        status
      );
    }
    if (status === 401) {
      setAuthToken(null);
    }
    const detail = extractDetail(axiosErr.response.data, axiosErr.message || `HTTP ${status}`);
    throw new ApiError('http', detail, status);
  }
}

function normalizeGithubSlug(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
}

function extractGithubSlugFromUrl(repoUrl: string | null): string | null {
  if (!repoUrl) return null;
  const match = repoUrl.match(/github\.com\/([^/\s]+\/[^/\s?#]+)/i);
  if (!match) return null;
  return match[1].replace(/\.git$/i, '').toLowerCase();
}

export const api = {
  checkHealth: async (): Promise<{ connected: boolean; database?: string; error?: string }> => {
    try {
      const health = await requestJson<HealthResponse>({ method: 'GET', url: '/health' });
      if (health.status !== 'ok') {
        return { connected: false, error: 'Unexpected health payload' };
      }
      try {
        const dbHealth = await requestJson<HealthResponse>({ method: 'GET', url: '/health/db' });
        return { connected: true, database: dbHealth.database };
      } catch {
        return { connected: true };
      }
    } catch (err) {
      return {
        connected: false,
        error: err instanceof Error ? err.message : 'Backend offline',
      };
    }
  },

  getPackages: (params?: {
    registry?: Registry | string;
    search?: string;
    skip?: number;
    limit?: number;
  }) => {
    const query: Record<string, string | number> = {
      skip: params?.skip ?? 0,
      limit: params?.limit ?? 100,
    };
    if (params?.registry && params.registry !== 'all') {
      query.registry = params.registry;
    }
    if (params?.search?.trim()) {
      query.search = params.search.trim();
    }
    return requestJson<PackageListResponse>({
      method: 'GET',
      url: '/packages/',
      params: query,
    });
  },

  getPackage: (id: number) =>
    requestJson<Package>({
      method: 'GET',
      url: `/packages/${id}`,
    }),

  findPackageByRef: async (registry: Registry, rawName: string): Promise<Package | null> => {
    const cleanName = registry === 'github' ? normalizeGithubSlug(rawName) : rawName.trim();
    if (!cleanName) return null;

    const res = await api.getPackages({
      registry,
      search: cleanName,
      limit: 100,
    });

    const exact = res.items.find(
      (item) =>
        item.registry === registry &&
        item.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (exact) return exact;

    if (registry === 'github') {
      const targetSlug = cleanName.toLowerCase();
      const parts = targetSlug.split('/');
      const repoPart = parts[1] || parts[0];
      const fallbackRes = await api.getPackages({
        search: repoPart,
        limit: 100,
      });
      const byRepoUrl = fallbackRes.items.find(
        (item) => extractGithubSlugFromUrl(item.repo_url) === targetSlug
      );
      if (byRepoUrl) return byRepoUrl;
    }

    return null;
  },

  getPackageScore: (id: number) =>
    requestJson<PackageScoreResponse>({
      method: 'GET',
      url: `/packages/${id}/score`,
    }),

  getHistory: (id: number, limit = 30) =>
    requestJson<ScoreHistoryResponse>({
      method: 'GET',
      url: `/packages/${id}/history`,
      params: { limit },
    }),

  getContributors: (id: number) =>
    requestJson<ContributorsResponse>({
      method: 'GET',
      url: `/packages/${id}/contributors`,
    }),

  getAdvisories: (id: number) =>
    requestJson<AdvisoriesResponse>({
      method: 'GET',
      url: `/packages/${id}/advisories`,
    }),

  getIngestionStatus: (id: number) =>
    requestJson<PackageIngestionResponse>({
      method: 'GET',
      url: `/ingestion/packages/${id}`,
    }),

  getGlobalIngestionStatus: () =>
    requestJson<GlobalIngestionOverview>({
      method: 'GET',
      url: '/ingestion/status',
    }),

  getTreeRisk: async (id: number): Promise<TreeRisk | null> => {
    try {
      return await requestJson<TreeRisk>({
        method: 'GET',
        url: `/packages/${id}/tree-risk`,
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        return null;
      }
      throw err;
    }
  },

  getLeaderboard: async (registry?: 'all' | Registry, search?: string): Promise<Package[]> => {
    const all: Package[] = [];
    const pageSize = 100;
    let skip = 0;
    let total = Infinity;

    while (skip < total && skip < 500) {
      const page = await api.getPackages({
        registry: registry && registry !== 'all' ? registry : undefined,
        search: search?.trim() || undefined,
        skip,
        limit: pageSize,
      });
      all.push(...page.items);
      total = page.total;
      if (page.items.length < pageSize) break;
      skip += pageSize;
    }

    return all.sort((a, b) => {
      if (a.current_score === null && b.current_score === null) {
        return a.name.localeCompare(b.name);
      }
      if (a.current_score === null) return 1;
      if (b.current_score === null) return -1;
      return a.current_score - b.current_score;
    });
  },

  register: (email: string, password: string) =>
    requestJson<RegisterResponse>({
      method: 'POST',
      url: '/auth/register',
      data: { email, password },
    }),

  login: async (email: string, password: string): Promise<LoginResponse> => {
    const data = await requestJson<LoginResponse>({
      method: 'POST',
      url: '/auth/login',
      data: { email, password },
    });
    setAuthToken(data.access_token);
    return data;
  },

  getMe: () =>
    requestJson<User>({
      method: 'GET',
      url: '/auth/me',
    }),

  logout: () => {
    setAuthToken(null);
  },

  getWatchlist: () =>
    requestJson<WatchlistListResponse>({
      method: 'GET',
      url: '/watchlists/',
    }),

  addToWatchlist: (packageId: number) =>
    requestJson<WatchlistCreateResponse>({
      method: 'POST',
      url: '/watchlists/',
      data: { package_id: packageId },
    }),

  removeFromWatchlist: (packageId: number) =>
    requestJson<{ message: string; package_id: number }>({
      method: 'DELETE',
      url: `/watchlists/${packageId}`,
    }),
};
