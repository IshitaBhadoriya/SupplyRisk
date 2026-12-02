export type Registry = 'npm' | 'pypi' | 'github';

export interface Package {
  id: number;
  registry: Registry;
  name: string;
  repo_url: string | null;
  current_score: number | null;
  last_scored_at: string | null;
}

export interface PackageListResponse {
  total: number;
  skip: number;
  limit: number;
  items: Package[];
}

export interface SignalDetail {
  available: boolean;
  weight: number;
  risk: number | null;
  reason: string;
  has_data?: boolean;
  top_contributor?: string | null;
  top_contributor_share_pct?: number | null;
  total_contributors?: number;
  earliest_count?: number;
  latest_count?: number;
  months_measured?: number;
  data_points?: number;
  advisory_count?: number;
  worst_days_open?: number;
  worst_advisory_index?: number | null;
  recent_count?: number;
  previous_count?: number;
  window_months?: number;
}

export interface PackageScoreResponse {
  package: {
    id: number;
    name: string;
    registry: Registry;
    repo_url: string | null;
  };
  health_score: number | null;
  score_scale: string;
  composite_risk: number | null;
  scoring_status: 'complete' | 'partial' | 'insufficient_data';
  data_coverage_pct: number;
  unavailable_signals: string[];
  signals: {
    bus_factor: SignalDetail;
    contributor_churn: SignalDetail;
    advisory_response: SignalDetail;
    release_cadence_decay: SignalDetail;
  };
  calculated_at: string;
  data_notes: Record<string, string>;
}

export interface ScoreHistory {
  score: number;
  scored_at: string;
  bus_factor: number | null;
  churn_rate: number | null;
  advisory_gap_days: number | null;
}

export interface ScoreHistoryResponse {
  package_id: number;
  count: number;
  history: ScoreHistory[];
}

export interface Contributor {
  username: string;
  commit_count: number;
  first_commit_at: string | null;
  last_commit_at: string | null;
}

export interface ContributorsResponse {
  package_id: number;
  count: number;
  contributors: Contributor[];
}

export interface Advisory {
  severity: string | null;
  published_at: string | null;
  patched_at: string | null;
}

export interface AdvisoriesResponse {
  package_id: number;
  count: number;
  advisories: Advisory[];
}

export interface TreeRisk {
  package_id: number;
  own_score: number | null;
  tree_size: number;
  worst_dependency_score: number | null;
  avg_dependency_score: number | null;
  max_depth_reached: number | null;
  aggregate_score: number | null;
}

export interface IngestionSourceStatus {
  source: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'not_found' | string;
  last_attempt_at: string | null;
  last_success_at: string | null;
  records_found: number;
  error_message: string | null;
}

export interface PackageIngestionResponse {
  package: {
    id: number;
    name: string;
    registry: Registry;
  };
  ingestion_status: IngestionSourceStatus[];
}

export interface GlobalIngestionOverview {
  total_packages: number;
  total_ingestion_records: number;
  sources: Record<
    string,
    {
      total_packages_tracked: number;
      status_counts: Record<string, number>;
      total_records_found: number;
      last_success_at: string | null;
    }
  >;
}

export interface HealthResponse {
  status: string;
  database?: string;
}

export interface User {
  id: number;
  email: string;
  is_active: boolean;
  created_at?: string;
}

export interface RegisterResponse {
  message: string;
  user: User;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface WatchlistEntry {
  id: number;
  package_id: number;
  package_name: string;
  registry: Registry;
  repo_url?: string | null;
  current_score: number | null;
  added_at: string | null;
  user_id?: number;
}

export interface WatchlistListResponse {
  user_id: number;
  count: number;
  watchlist: WatchlistEntry[];
}

export interface WatchlistCreateResponse {
  message: string;
  watchlist: WatchlistEntry;
}
