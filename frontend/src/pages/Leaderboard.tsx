import { useState, type FC } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldAlert } from 'lucide-react';
import { api, isOfflineError } from '../api/client';
import { BackendOfflineCard } from '../components/BackendOfflineCard';
import type { Registry } from '../types/api';

const REGISTRIES: Array<{ id: 'all' | Registry; label: string }> = [
  { id: 'all', label: 'All Ecosystems' },
  { id: 'npm', label: 'npm' },
  { id: 'pypi', label: 'PyPI' },
  { id: 'github', label: 'GitHub' },
];

const Leaderboard: FC = () => {
  const [selectedRegistry, setSelectedRegistry] = useState<'all' | Registry>('all');
  const [search, setSearch] = useState('');

  const {
    data: items = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['leaderboard', selectedRegistry, search],
    queryFn: () => api.getLeaderboard(selectedRegistry, search),
    retry: false,
  });

  if (error && isOfflineError(error)) {
    return (
      <div className="py-12">
        <BackendOfflineCard
          title="Leaderboard Unavailable (Backend Offline)"
          message={error.message}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <ShieldAlert className="w-8 h-8 text-rose-400" /> OpenLens Risk Leaderboard
          </h1>
          <p className="text-muted mt-1">
            Indexed packages ranked from highest supply-chain risk (lowest health score) to safest.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter packages..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {REGISTRIES.map((reg) => (
          <button
            key={reg.id}
            type="button"
            onClick={() => setSelectedRegistry(reg.id)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              selectedRegistry === reg.id
                ? 'bg-primary text-white'
                : 'bg-white/5 text-muted hover:text-white'
            }`}
          >
            {reg.label}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-muted">Loading real packages from OpenLens API...</div>
        ) : error ? (
          <div className="p-12 text-center text-rose-400">
            {error instanceof Error ? error.message : 'Failed to load packages.'}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-muted">No packages match your current filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase text-muted">
                  <th className="py-4 px-6">Rank</th>
                  <th className="py-4 px-6">Package</th>
                  <th className="py-4 px-6">Ecosystem</th>
                  <th className="py-4 px-6">Health Score</th>
                  <th className="py-4 px-6">Last Scored</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {items.map((item, index) => {
                  const score = item.current_score;
                  const scoreColor =
                    score === null
                      ? 'text-muted'
                      : score >= 80
                        ? 'text-emerald-400'
                        : score >= 50
                          ? 'text-amber-400'
                          : 'text-rose-400';

                  return (
                    <tr key={item.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-4 px-6 font-mono text-muted">#{index + 1}</td>
                      <td className="py-4 px-6 font-semibold">
                        <Link
                          to={`/package/${item.registry}/${encodeURIComponent(item.name)}`}
                          className="hover:text-primary transition-colors"
                        >
                          {item.name}
                        </Link>
                      </td>
                      <td className="py-4 px-6">
                        <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-white/10">
                          {item.registry}
                        </span>
                      </td>
                      <td className={`py-4 px-6 font-black text-base ${scoreColor}`}>
                        {score !== null ? `${score.toFixed(0)} / 100` : 'Unscored'}
                      </td>
                      <td className="py-4 px-6 text-muted">
                        {item.last_scored_at
                          ? new Date(item.last_scored_at).toLocaleDateString()
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
