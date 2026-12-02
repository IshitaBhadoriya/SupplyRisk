import { useState, type FC } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { api, getAuthToken, isOfflineError } from '../api/client';
import { BackendOfflineCard } from '../components/BackendOfflineCard';
import type { Registry, SignalDetail } from '../types/api';

function getScoreColor(score: number | null): string {
  if (score === null) return 'text-muted';
  if (score >= 80) return 'text-emerald-400';
  if (score >= 50) return 'text-amber-400';
  return 'text-rose-400';
}

function getScoreBg(score: number | null): string {
  if (score === null) return 'border-white/10 bg-white/5';
  if (score >= 80) return 'border-emerald-500/30 bg-emerald-500/5';
  if (score >= 50) return 'border-amber-500/30 bg-amber-500/5';
  return 'border-rose-500/30 bg-rose-500/5';
}

function getRiskTier(score: number | null): string {
  if (score === null) return 'Unscored';
  if (score >= 80) return 'Low Risk';
  if (score >= 50) return 'Moderate Risk';
  return 'High Risk';
}

function signalHealth(signal?: SignalDetail): number | null {
  if (!signal || !signal.available || signal.risk === null) return null;
  return Math.max(0, Math.min(100, Math.round(100 - signal.risk)));
}

interface SignalCardProps {
  title: string;
  signal?: SignalDetail;
  metricLabel: string;
}

const SignalCard: FC<SignalCardProps> = ({ title, signal, metricLabel }) => {
  const health = signalHealth(signal);
  const weightPct = signal ? Math.round(signal.weight * 100) : null;

  return (
    <div className="card p-5 flex flex-col justify-between space-y-3">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-bold text-xs text-muted uppercase tracking-wider">
            {title}
            {weightPct !== null ? ` (${weightPct}%)` : ''}
          </h4>
          <span className={`text-lg font-black ${getScoreColor(health)}`}>
            {health !== null ? health : '—'}
          </span>
        </div>
        <div className="text-xs font-semibold text-white/90 mb-3">{metricLabel}</div>
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          {health !== null && (
            <div
              className={`h-full transition-all duration-500 ${
                health >= 80 ? 'bg-emerald-500' : health >= 50 ? 'bg-amber-500' : 'bg-rose-500'
              }`}
              style={{ width: `${health}%` }}
            />
          )}
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-xs text-muted leading-relaxed">
          {signal?.reason || 'No signal telemetry available yet.'}
        </p>
        {signal && signal.has_data === false && (
          <span className="inline-block text-[10px] font-semibold uppercase tracking-wider text-amber-400">
            Insufficient source data
          </span>
        )}
      </div>
    </div>
  );
};

const PackageDetail: FC = () => {
  const { registry, '*': rawName } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [treeExpanded, setTreeExpanded] = useState(true);
  const [watchError, setWatchError] = useState<string | null>(null);

  const decodedName = (() => {
    if (!rawName) return '';
    try {
      return decodeURIComponent(rawName);
    } catch {
      return rawName;
    }
  })();

  const validRegistry: Registry =
    registry === 'npm' || registry === 'pypi' || registry === 'github' ? registry : 'npm';

  const {
    data: pkg,
    isLoading: pkgLoading,
    isFetching: pkgFetching,
    error: pkgError,
    refetch: refetchPkg,
  } = useQuery({
    queryKey: ['package', validRegistry, decodedName],
    queryFn: () => api.findPackageByRef(validRegistry, decodedName),
    enabled: !!registry && !!decodedName,
    retry: false,
  });

  const { data: ingestionData } = useQuery({
    queryKey: ['ingestion', pkg?.id],
    queryFn: () => api.getIngestionStatus(pkg!.id),
    enabled: !!pkg?.id,
    refetchInterval: (query) => {
      const statuses = query.state.data?.ingestion_status ?? [];
      const active = statuses.some((s) => s.status === 'pending' || s.status === 'running');
      return active ? 3000 : false;
    },
  });

  const isIndexing = (ingestionData?.ingestion_status ?? []).some(
    (s) => s.status === 'pending' || s.status === 'running'
  );

  const { data: scoreData, refetch: refetchScore } = useQuery({
    queryKey: ['package-score', pkg?.id],
    queryFn: () => api.getPackageScore(pkg!.id),
    enabled: !!pkg?.id,
    refetchInterval: isIndexing ? 3000 : false,
  });

  const { data: historyData } = useQuery({
    queryKey: ['history', pkg?.id],
    queryFn: () => api.getHistory(pkg!.id),
    enabled: !!pkg?.id,
    refetchInterval: isIndexing ? 5000 : false,
  });

  const { data: contributorsData } = useQuery({
    queryKey: ['contributors', pkg?.id],
    queryFn: () => api.getContributors(pkg!.id),
    enabled: !!pkg?.id,
    refetchInterval: isIndexing ? 5000 : false,
  });

  const { data: advisoriesData } = useQuery({
    queryKey: ['advisories', pkg?.id],
    queryFn: () => api.getAdvisories(pkg!.id),
    enabled: !!pkg?.id,
    refetchInterval: isIndexing ? 5000 : false,
  });

  const { data: treeData } = useQuery({
    queryKey: ['tree-risk', pkg?.id],
    queryFn: () => api.getTreeRisk(pkg!.id),
    enabled: !!pkg?.id,
    retry: false,
  });

  const hasToken = !!getAuthToken();
  const { data: watchlistData } = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => api.getWatchlist(),
    enabled: hasToken,
    retry: false,
  });

  const watchlistItem = watchlistData?.watchlist.find((i) => i.package_id === pkg?.id);

  const watchMutation = useMutation({
    mutationFn: async () => {
      if (!pkg) return;
      setWatchError(null);
      if (watchlistItem) {
        await api.removeFromWatchlist(pkg.id);
      } else {
        await api.addToWatchlist(pkg.id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err) => {
      setWatchError(err instanceof Error ? err.message : 'Unable to update watchlist.');
    },
  });

  if (pkgLoading) {
    return (
      <div className="flex items-center justify-center gap-3 min-h-[50vh] text-muted">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
        <span>Loading package telemetry from OpenLens...</span>
      </div>
    );
  }

  if (pkgError && isOfflineError(pkgError)) {
    return (
      <div className="py-12">
        <BackendOfflineCard
          title="Unable to Load Package"
          message={pkgError.message}
          onRetry={() => refetchPkg()}
          retrying={pkgFetching}
        />
      </div>
    );
  }

  if (pkgError) {
    return (
      <div className="max-w-2xl mx-auto text-center py-20 space-y-4">
        <AlertCircle className="w-16 h-16 text-rose-400 mx-auto" />
        <h1 className="text-2xl font-bold">Failed to Query Package</h1>
        <p className="text-muted">
          {pkgError instanceof Error ? pkgError.message : 'Unexpected API error'}
        </p>
        <button
          type="button"
          onClick={() => refetchPkg()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="max-w-2xl mx-auto text-center py-20 space-y-5">
        <AlertCircle className="w-16 h-16 text-muted mx-auto" />
        <h1 className="text-2xl font-bold">Package Not Indexed Yet</h1>
        <p className="text-muted leading-relaxed">
          “{decodedName}” ({validRegistry}) has not been crawled or stored in the OpenLens backend database yet.
          The current backend exposes read-only ingestion status endpoints (
          <code className="text-xs bg-white/5 px-1.5 py-0.5 rounded">GET /ingestion/status</code>
          ); run the backend crawler or Celery worker to ingest new packages.
        </p>
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            type="button"
            onClick={() => refetchPkg()}
            disabled={pkgFetching}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-sm font-semibold"
          >
            <RefreshCw className={`w-4 h-4 ${pkgFetching ? 'animate-spin' : ''}`} />
            Check Again
          </button>
          <Link to="/" className="text-primary font-bold hover:underline text-sm">
            Back to Explorer
          </Link>
        </div>
      </div>
    );
  }

  const score = scoreData?.health_score ?? pkg.current_score ?? null;
  const history = historyData?.history ?? [];
  const chartData = [...history].reverse();
  const contributors = contributorsData?.contributors ?? [];
  const advisories = advisoriesData?.advisories ?? [];
  const signals = scoreData?.signals;

  const busMetric = signals?.bus_factor?.top_contributor_share_pct != null
    ? `${signals.bus_factor.top_contributor_share_pct}% top share · ${signals.bus_factor.total_contributors ?? contributors.length} contributors`
    : `${contributors.length} contributor${contributors.length === 1 ? '' : 's'} recorded`;

  const churnMetric =
    signals?.contributor_churn?.earliest_count != null &&
    signals?.contributor_churn?.latest_count != null
      ? `${signals.contributor_churn.earliest_count} → ${signals.contributor_churn.latest_count} active (${signals.contributor_churn.months_measured ?? 12}mo)`
      : 'Activity trend';

  const advisoryMetric =
    signals?.advisory_response?.advisory_count != null
      ? signals.advisory_response.advisory_count === 0
        ? '0 advisories on record'
        : `${signals.advisory_response.advisory_count} advisories · ${signals.advisory_response.worst_days_open ?? 0}d worst`
      : `${advisories.length} advisories`;

  const cadenceMetric =
    signals?.release_cadence_decay?.recent_count != null
      ? `${signals.release_cadence_decay.recent_count} recent vs ${signals.release_cadence_decay.previous_count ?? 0} prior`
      : 'Commit cadence';

  const handleWatchClick = () => {
    if (!hasToken) {
      navigate('/watchlist');
      return;
    }
    watchMutation.mutate();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {isIndexing && (
        <div className="card border-primary/30 bg-primary/10 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
            <span>
              <strong>Ingestion in progress...</strong> Indexing repository telemetry and security
              advisories for {pkg.name}. This view refreshes automatically.
            </span>
          </div>
          <button
            type="button"
            onClick={() => refetchScore()}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-primary/20 hover:bg-primary/30 text-white"
          >
            Refresh Now
          </button>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-widest text-primary bg-primary/10 px-2.5 py-0.5 rounded">
              {pkg.registry}
            </span>
            <h1 className="text-3xl font-bold truncate max-w-md md:max-w-xl">{pkg.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
            {pkg.repo_url && (
              <a
                href={pkg.repo_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 hover:text-white transition-colors"
              >
                <ExternalLink className="w-4 h-4" /> Repository
              </a>
            )}
            <span className="flex items-center gap-1">
              <Calendar className="w-4 h-4" />{' '}
              {pkg.last_scored_at
                ? `Scored ${new Date(pkg.last_scored_at).toLocaleDateString()}`
                : scoreData?.calculated_at
                  ? `Calculated ${new Date(scoreData.calculated_at).toLocaleDateString()}`
                  : 'Not yet persisted'}
            </span>
            {scoreData && (
              <span className="text-xs px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">
                Status: {scoreData.scoring_status} ({scoreData.data_coverage_pct}% signal weight)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5">
          <button
            type="button"
            onClick={handleWatchClick}
            disabled={watchMutation.isPending}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold border transition-colors ${
              watchlistItem
                ? 'bg-primary/15 border-primary text-primary'
                : 'bg-white/5 border-white/10 hover:bg-white/10 text-white'
            }`}
          >
            {watchlistItem ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
            {!hasToken
              ? 'Sign in to Watch'
              : watchlistItem
                ? 'Watching'
                : 'Watch Package'}
          </button>
          {watchError && <span className="text-xs text-rose-400">{watchError}</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div
          className={`card p-8 flex flex-col items-center justify-center text-center space-y-3 border ${getScoreBg(score)}`}
        >
          <span className="text-xs font-bold uppercase tracking-widest text-muted">
            Composite Health Score
          </span>
          <div className={`text-7xl font-black ${getScoreColor(score)}`}>
            {score !== null ? score.toFixed(0) : '—'}
          </div>
          <span className={`text-lg font-bold ${getScoreColor(score)}`}>{getRiskTier(score)}</span>
          <p className="text-xs text-muted">0 = Critical Supply Risk · 100 = Healthy</p>
        </div>

        <div className="card p-6 lg:col-span-2 flex flex-col min-h-[300px]">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-bold flex items-center gap-2">
              <History className="w-4 h-4 text-muted" /> Score History Trend
            </h3>
            <span className="text-xs text-muted">0–100 Health Scale</span>
          </div>
          <div className="flex-1 w-full min-h-[220px]">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#232326" vertical={false} />
                  <XAxis
                    dataKey="scored_at"
                    tickFormatter={(val) =>
                      new Date(val).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    }
                    stroke="#71717a"
                    fontSize={12}
                  />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111113',
                      border: '1px solid #232326',
                      borderRadius: '8px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#3b82f6"
                    fillOpacity={1}
                    fill="url(#colorScore)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted">
                No historical snapshots recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SignalCard title="Bus Factor" signal={signals?.bus_factor} metricLabel={busMetric} />
        <SignalCard
          title="Contributor Churn"
          signal={signals?.contributor_churn}
          metricLabel={churnMetric}
        />
        <SignalCard
          title="Advisory Response"
          signal={signals?.advisory_response}
          metricLabel={advisoryMetric}
        />
        <SignalCard
          title="Release Cadence"
          signal={signals?.release_cadence_decay}
          metricLabel={cadenceMetric}
        />
      </div>

      <div className="card p-6 overflow-hidden">
        <button
          type="button"
          onClick={() => setTreeExpanded(!treeExpanded)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h3 className="font-bold text-lg">Recursive Dependency Tree Risk</h3>
            <p className="text-xs text-muted">Transitive blast radius across nested dependencies</p>
          </div>
          {treeExpanded ? (
            <ChevronDown className="w-5 h-5 text-muted" />
          ) : (
            <ChevronRight className="w-5 h-5 text-muted" />
          )}
        </button>

        {treeExpanded &&
          (treeData ? (
            <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6">
              <div>
                <span className="text-xs font-bold text-muted uppercase">Aggregate Score</span>
                <div
                  className={`text-2xl font-black mt-1 ${getScoreColor(treeData.aggregate_score ?? score)}`}
                >
                  {(treeData.aggregate_score ?? score) !== null
                    ? `${(treeData.aggregate_score ?? score)!.toFixed(0)} / 100`
                    : 'N/A'}
                </div>
              </div>
              <div>
                <span className="text-xs font-bold text-muted uppercase">Transitive Packages</span>
                <div className="text-2xl font-black mt-1">{treeData.tree_size}</div>
              </div>
              <div>
                <span className="text-xs font-bold text-muted uppercase">Weakest Link</span>
                <div
                  className={`text-2xl font-black mt-1 ${getScoreColor(treeData.worst_dependency_score)}`}
                >
                  {treeData.worst_dependency_score ?? 'N/A'}
                </div>
              </div>
              <div>
                <span className="text-xs font-bold text-muted uppercase">Max Depth</span>
                <div className="text-2xl font-black mt-1">
                  {treeData.max_depth_reached !== null ? `${treeData.max_depth_reached} levels` : 'N/A'}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 pt-4 border-t border-white/10 text-xs text-muted">
              Dependency tree risk endpoint (<code className="bg-white/5 px-1 rounded">/packages/{pkg.id}/tree-risk</code>) is not exposed by this backend instance.
            </div>
          ))}
      </div>

      {ingestionData && ingestionData.ingestion_status.length > 0 && (
        <div className="card p-6 space-y-3">
          <h3 className="font-bold text-sm uppercase tracking-wider text-muted">
            Ingestion Pipeline Telemetry
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ingestionData.ingestion_status.map((item) => (
              <div
                key={item.source}
                className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="uppercase">{item.source}</span>
                  <span
                    className={
                      item.status === 'success'
                        ? 'text-emerald-400'
                        : item.status === 'failed'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                    }
                  >
                    {item.status}
                  </span>
                </div>
                <div className="text-muted">{item.records_found} records</div>
                {item.error_message && (
                  <div className="text-rose-400 truncate" title={item.error_message}>
                    {item.error_message}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6 space-y-4">
          <h3 className="font-bold flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" /> Top Contributors ({contributors.length})
          </h3>
          {contributors.length > 0 ? (
            <div className="divide-y divide-white/10">
              {contributors.slice(0, 10).map((c) => (
                <div key={c.username} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium">@{c.username}</span>
                  <span className="text-muted">{c.commit_count.toLocaleString()} commits</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No contributor breakdown available.</p>
          )}
        </div>

        <div className="card p-6 space-y-4">
          <h3 className="font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" /> Security Advisories ({advisories.length})
          </h3>
          {advisories.length > 0 ? (
            <div className="divide-y divide-white/10">
              {advisories.map((adv, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between text-sm gap-2">
                  <span className="uppercase text-xs font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-400">
                    {adv.severity || 'unknown'}
                  </span>
                  <span className="text-muted text-right">
                    {adv.published_at
                      ? `Published ${new Date(adv.published_at).toLocaleDateString()}`
                      : 'Unknown date'}{' '}
                    · {adv.patched_at ? `Patched ${new Date(adv.patched_at).toLocaleDateString()}` : 'Unpatched'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">No known OSV advisories recorded for this package.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PackageDetail;
