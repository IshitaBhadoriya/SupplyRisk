import { useEffect, useState, type FC, type SubmitEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, LogIn, LogOut, Plus, Trash2, UserPlus } from 'lucide-react';
import { api, getAuthToken, isOfflineError, onAuthChange } from '../api/client';
import { BackendOfflineCard } from '../components/BackendOfflineCard';
import type { Registry } from '../types/api';

const Watchlist: FC = () => {
  const queryClient = useQueryClient();
  const [registry, setRegistry] = useState<Registry>('npm');
  const [pkgName, setPkgName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [hasToken, setHasToken] = useState<boolean>(() => !!getAuthToken());
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    return onAuthChange(() => {
      setHasToken(!!getAuthToken());
    });
  }, []);

  const { data: user } = useQuery({
    queryKey: ['auth-me', hasToken],
    queryFn: () => api.getMe(),
    enabled: hasToken,
    retry: false,
  });

  const {
    data: watchlistData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => api.getWatchlist(),
    enabled: hasToken,
    retry: false,
  });

  const authMutation = useMutation({
    mutationFn: async () => {
      setAuthError(null);
      if (authMode === 'register') {
        await api.register(email.trim(), password);
      }
      await api.login(email.trim(), password);
    },
    onSuccess: () => {
      setPassword('');
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err) => {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    },
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      setActionError(null);
      const target = await api.findPackageByRef(registry, pkgName.trim());
      if (!target) {
        throw new Error(`Package "${pkgName.trim()}" (${registry}) is not indexed in the backend yet.`);
      }
      return api.addToWatchlist(target.id);
    },
    onSuccess: () => {
      setPkgName('');
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Failed to add package.');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (packageId: number) => api.removeFromWatchlist(packageId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Failed to remove package.');
    },
  });

  const handleAdd = (e: SubmitEvent) => {
    e.preventDefault();
    if (!pkgName.trim()) return;
    addMutation.mutate();
  };

  const handleAuthSubmit = (e: SubmitEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    authMutation.mutate();
  };

  if (error && isOfflineError(error)) {
    return (
      <div className="py-12">
        <BackendOfflineCard
          title="Watchlist Unavailable (Backend Offline)"
          message={error.message}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      </div>
    );
  }

  if (!hasToken) {
    return (
      <div className="max-w-md mx-auto py-8 space-y-6">
        <div className="text-center space-y-2">
          <Bookmark className="w-10 h-10 text-primary mx-auto" />
          <h1 className="text-3xl font-bold">OpenLens Watchlist</h1>
          <p className="text-sm text-muted">
            Sign in or create an account to save and monitor packages in your personal watchlist.
          </p>
        </div>

        <div className="card space-y-5">
          <div className="flex rounded-xl bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                authMode === 'login' ? 'bg-primary text-white' : 'text-muted hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`flex-1 py-2 text-sm font-semibold rounded-lg transition-colors ${
                authMode === 'register' ? 'bg-primary text-white' : 'text-muted hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted" htmlFor="auth-email">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted" htmlFor="auth-password">
                Password {authMode === 'register' ? '(min 8 characters)' : ''}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={authMode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-primary"
              />
            </div>

            {authError && (
              <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authMutation.isPending}
              className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {authMode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {authMutation.isPending
                ? 'Submitting...'
                : authMode === 'login'
                  ? 'Sign In'
                  : 'Create Account & Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const watchlist = watchlistData?.watchlist ?? [];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Bookmark className="w-8 h-8 text-primary" /> OpenLens Watchlist
          </h1>
          <p className="text-muted mt-1">
            Monitor critical dependencies for bus-factor drops, maintainer churn, and unpatched advisories.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {user && <span className="text-xs text-muted">{user.email}</span>}
          <button
            type="button"
            onClick={() => {
              api.logout();
              queryClient.removeQueries({ queryKey: ['watchlist'] });
              queryClient.removeQueries({ queryKey: ['auth-me'] });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <form onSubmit={handleAdd} className="card p-4 flex flex-col sm:flex-row gap-3">
        <select
          value={registry}
          onChange={(e) => setRegistry(e.target.value as Registry)}
          className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none"
        >
          <option value="npm">npm</option>
          <option value="pypi">PyPI</option>
          <option value="github">GitHub</option>
        </select>
        <input
          type="text"
          value={pkgName}
          onChange={(e) => setPkgName(e.target.value)}
          placeholder="Add indexed package (e.g. express, requests)..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={addMutation.isPending}
          className="px-5 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" /> {addMutation.isPending ? 'Adding...' : 'Add Package'}
        </button>
      </form>

      {actionError && (
        <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3">
          {actionError}
        </div>
      )}

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-muted">Loading watchlist...</div>
        ) : watchlist.length === 0 ? (
          <div className="p-12 text-center text-muted">
            Your watchlist is empty. Add an indexed package above or click “Watch Package” on any package detail page.
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {watchlist.map((item) => {
              const score = item.current_score;

              return (
                <div
                  key={item.id}
                  className="p-5 flex items-center justify-between gap-4 hover:bg-white/5 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-white/10">
                        {item.registry}
                      </span>
                      <Link
                        to={`/package/${item.registry}/${encodeURIComponent(item.package_name)}`}
                        className="font-bold text-base hover:text-primary transition-colors"
                      >
                        {item.package_name}
                      </Link>
                    </div>
                    <div className="text-xs text-muted">
                      {item.added_at ? `Added ${new Date(item.added_at).toLocaleDateString()}` : 'Saved'}
                    </div>
                  </div>

                  <div className="flex items-center gap-6">
                    {typeof score === 'number' && (
                      <div className="text-right">
                        <div className="text-xs text-muted uppercase">Health</div>
                        <div
                          className={`font-black text-lg ${
                            score >= 80
                              ? 'text-emerald-400'
                              : score >= 50
                                ? 'text-amber-400'
                                : 'text-rose-400'
                          }`}
                        >
                          {score.toFixed(0)}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => removeMutation.mutate(item.package_id)}
                      disabled={removeMutation.isPending}
                      title="Remove from watchlist"
                      className="p-2 rounded-lg text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Watchlist;
