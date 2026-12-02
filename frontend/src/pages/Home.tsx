import { useState, type FC, type SubmitEvent } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, GitBranch, Box, Terminal, ArrowRight, Database } from 'lucide-react';
import { api } from '../api/client';
import type { Registry } from '../types/api';

const QUICK_EXAMPLES: Array<{ registry: Registry; name: string; label: string }> = [
  { registry: 'npm', name: 'express', label: 'express (npm)' },
  { registry: 'pypi', name: 'requests', label: 'requests (PyPI)' },
  { registry: 'npm', name: 'lodash', label: 'lodash (npm)' },
  { registry: 'pypi', name: 'fastapi', label: 'fastapi (PyPI)' },
];

const Home: FC = () => {
  const [registry, setRegistry] = useState<Registry>('npm');
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const { data: overview } = useQuery({
    queryKey: ['ingestion-overview'],
    queryFn: () => api.getGlobalIngestionStatus(),
    retry: false,
  });

  const { data: recentPackages } = useQuery({
    queryKey: ['packages-preview'],
    queryFn: () => api.getPackages({ limit: 6 }),
    retry: false,
  });

  const handleSearch = (e: SubmitEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/package/${registry}/${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-12 md:py-20">
      <div className="text-center mb-12">
        <h1 className="text-4xl md:text-6xl font-extrabold mb-6 tracking-tight">
          Quantify Open-Source <span className="text-primary">Supply Risk</span>
        </h1>
        <p className="text-xl text-muted max-w-2xl mx-auto">
          OpenLens analyzes open-source packages using real ingested signals: bus factor,
          contributor churn, OSV advisory response, and release cadence decay.
        </p>
      </div>

      <div className="card shadow-2xl shadow-primary/5 p-2 mb-8">
        <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-muted">
              <Search className="w-5 h-5" />
            </div>
            <input
              type="text"
              className="w-full bg-transparent border-none focus:ring-0 py-4 pl-12 pr-4 text-lg placeholder:text-muted/50"
              placeholder={
                registry === 'github'
                  ? 'owner/repo'
                  : registry === 'npm'
                    ? 'express or @scope/name'
                    : 'requests'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="flex border-t md:border-t-0 md:border-l border-border px-2">
            <select
              value={registry}
              onChange={(e) => setRegistry(e.target.value as Registry)}
              className="bg-transparent border-none focus:ring-0 py-4 px-4 text-sm font-medium uppercase tracking-wider"
            >
              <option value="npm">npm</option>
              <option value="pypi">PyPI</option>
              <option value="github">GitHub</option>
            </select>
          </div>

          <button
            type="submit"
            className="bg-primary hover:bg-primary/90 text-white font-bold py-4 px-8 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            Analyze <ArrowRight className="w-5 h-5" />
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <span className="text-sm text-muted mr-2 uppercase tracking-widest font-semibold">
          Quick Try:
        </span>
        {QUICK_EXAMPLES.map((ex) => (
          <Link
            key={`${ex.registry}-${ex.name}`}
            to={`/package/${ex.registry}/${encodeURIComponent(ex.name)}`}
            className="px-4 py-2 rounded-full border text-sm font-medium transition-all hover:scale-105 active:scale-95 bg-white/5 border-border text-white hover:bg-white/10"
          >
            {ex.label}
          </Link>
        ))}
      </div>

      {overview && (
        <div className="mt-12 card p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">
                {overview.total_packages.toLocaleString()} Indexed Packages
              </div>
              <div className="text-xs text-muted">
                {overview.total_ingestion_records.toLocaleString()} ingestion records across{' '}
                {Object.keys(overview.sources).length || 0} sources
              </div>
            </div>
          </div>
          {recentPackages && recentPackages.items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {recentPackages.items.slice(0, 4).map((pkg) => (
                <Link
                  key={pkg.id}
                  to={`/package/${pkg.registry}/${encodeURIComponent(pkg.name)}`}
                  className="text-xs px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:border-primary/40 text-zinc-200 transition-colors"
                >
                  {pkg.registry}:{pkg.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-8 mt-20">
        <div className="space-y-4">
          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <Box className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold">Multi-Registry</h3>
          <p className="text-muted leading-relaxed">
            Deep support for npm (including scoped packages), PyPI, and GitHub repositories.
          </p>
        </div>
        <div className="space-y-4">
          <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center text-success">
            <Terminal className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold">Real Signals</h3>
          <p className="text-muted leading-relaxed">
            Not just stars. OpenLens tracks commit concentration, active contributor trends, and OSV patch latency.
          </p>
        </div>
        <div className="space-y-4">
          <div className="w-12 h-12 rounded-xl bg-warning/10 flex items-center justify-center text-warning">
            <GitBranch className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold">Continuous Tracking</h3>
          <p className="text-muted leading-relaxed">
            Track score snapshots over time and save critical dependencies to your personal watchlist.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Home;
