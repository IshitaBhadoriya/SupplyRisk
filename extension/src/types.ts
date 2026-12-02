export type Registry = 'npm' | 'pypi' | 'github';

export type RiskTier = 'Low Risk' | 'Moderate Risk' | 'High Risk' | 'Critical Risk' | 'Unscored';

export type Trend = 'up' | 'down' | 'flat';

export type ErrorKind = 'indexing' | 'not_found' | 'offline' | 'error';

export interface Settings {
  apiBaseUrl: string;
  dashboardBaseUrl: string;
  authToken: string;
  userEmail: string;
}

export interface ContributorStat {
  username: string;
  commit_count: number;
}

export interface AdvisoryStat {
  severity?: string | null;
  published_at: string | null;
  patched_at: string | null;
}

export interface HistoryPoint {
  score: number;
  scored_at: string;
  bus_factor?: number | null;
}

export interface IngestionSourceRecord {
  source: string;
  status: string;
  records_found: number;
  error_message?: string | null;
}

export interface RiskPayload {
  ok: true;
  source: 'Live API';
  packageId: number;
  registry: Registry;
  name: string;
  score: number | null;
  tier: RiskTier;
  trend: Trend;
  busFactor: number | null;
  topMaintainerPct: number | null;
  advisoryCount: number;
  avgPatchDays: number | null;
  treeScore: number | null;
  scoringStatus: string | null;
  dataCoveragePct: number | null;
  history: number[];
  watched: boolean;
  authenticated: boolean;
  dashboardUrl: string;
}

export interface RiskError {
  ok: false;
  kind: ErrorKind;
  source: 'Live API';
  registry: Registry;
  name: string;
  packageId?: number;
  message: string;
  dashboardUrl: string;
}

export type RiskResponse = RiskPayload | RiskError;

export const DEFAULT_SETTINGS: Settings = {
  apiBaseUrl: 'http://localhost:8000',
  dashboardBaseUrl: 'http://localhost:5173',
  authToken: '',
  userEmail: '',
};
