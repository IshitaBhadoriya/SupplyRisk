import { useEffect, useState, type FC } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Shield,
  LayoutDashboard,
  Trophy,
  Bookmark,
  Zap,
  ServerOff,
  RefreshCw,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { api, API_BASE_URL, getAuthToken, onAuthChange } from '../api/client';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const Layout: React.FC = () => {
  const queryClient = useQueryClient();
  const [hasToken, setHasToken] = useState<boolean>(() => !!getAuthToken());

  useEffect(() => {
    return onAuthChange(() => {
      setHasToken(!!getAuthToken());
    });
  }, []);

  const {
    data: health,
    isLoading: healthLoading,
    isFetching: healthFetching,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['backend-health'],
    queryFn: () => api.checkHealth(),
    refetchInterval: 30000,
    retry: false,
  });

  const { data: currentUser } = useQuery({
    queryKey: ['auth-me', hasToken],
    queryFn: () => api.getMe(),
    enabled: hasToken && !!health?.connected,
    retry: false,
  });

  const isConnected = health?.connected === true;
  const isOffline = !healthLoading && health?.connected === false;

  const handleRetryAll = async () => {
    await refetchHealth();
    await queryClient.invalidateQueries();
  };

  const handleLogout = () => {
    api.logout();
    queryClient.removeQueries({ queryKey: ['watchlist'] });
    queryClient.removeQueries({ queryKey: ['auth-me'] });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="h-16 border-b border-border bg-card/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-4 h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 font-bold text-xl tracking-tight text-white">
              <Shield className="w-8 h-8 text-primary" />
              <span>
                Open<span className="text-primary">Lens</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink
                to="/"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted hover:text-white hover:bg-white/5'
                  )
                }
              >
                <LayoutDashboard className="w-4 h-4" />
                Explorer
              </NavLink>
              <NavLink
                to="/leaderboard"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted hover:text-white hover:bg-white/5'
                  )
                }
              >
                <Trophy className="w-4 h-4" />
                Leaderboard
              </NavLink>
              <NavLink
                to="/watchlist"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted hover:text-white hover:bg-white/5'
                  )
                }
              >
                <Bookmark className="w-4 h-4" />
                Watchlist
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {currentUser ? (
              <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-300 bg-white/5 border border-white/10 rounded-full px-3 py-1">
                <UserIcon className="w-3.5 h-3.5 text-primary" />
                <span className="max-w-[160px] truncate">{currentUser.email}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="text-muted hover:text-white transition-colors ml-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                to="/watchlist"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-white transition-colors px-2.5 py-1 rounded-lg hover:bg-white/5"
              >
                <UserIcon className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}

            {healthLoading ? (
              <div className="badge-checking">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Connecting...</span>
              </div>
            ) : isConnected ? (
              <div className="badge-live" title={`Connected to ${API_BASE_URL}`}>
                <Zap className="w-3 h-3" />
                <span>API Connected</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRetryAll}
                className="badge-offline hover:bg-danger/20 transition-colors cursor-pointer"
                title="Click to retry backend connection"
              >
                <ServerOff className="w-3 h-3" />
                <span>Backend Offline</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {isOffline && (
        <div className="border-b border-danger/30 bg-danger/10">
          <div className="container mx-auto px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <div className="flex items-start sm:items-center gap-2.5 text-rose-200">
              <ServerOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>Backend Offline</strong> — Unable to reach the OpenLens API (
                <code className="text-xs bg-black/30 px-1.5 py-0.5 rounded">{API_BASE_URL}</code>).
                Start the backend with{' '}
                <code className="text-xs bg-black/30 px-1.5 py-0.5 rounded">docker-compose up</code> or set{' '}
                <code className="text-xs bg-black/30 px-1.5 py-0.5 rounded">VITE_API_BASE_URL</code>.
              </span>
            </div>
            <button
              type="button"
              onClick={handleRetryAll}
              disabled={healthFetching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-danger/20 hover:bg-danger/30 border border-danger/30 text-white text-xs font-semibold shrink-0 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthFetching ? 'animate-spin' : ''}`} />
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 container mx-auto px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-border py-8 bg-card/20">
        <div className="container mx-auto px-4 text-center text-muted text-sm">
          <p>© 2026 OpenLens. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
