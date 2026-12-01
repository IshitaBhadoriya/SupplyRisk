import type { FC } from 'react';
import { RefreshCw, ServerOff } from 'lucide-react';
import { API_BASE_URL } from '../api/client';

interface BackendOfflineCardProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
}

export const BackendOfflineCard: FC<BackendOfflineCardProps> = ({
  title = 'Backend Offline',
  message,
  onRetry,
  retrying = false,
}) => {
  return (
    <div className="card border-danger/30 bg-danger/5 p-8 max-w-2xl mx-auto text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-danger/15 text-danger flex items-center justify-center mx-auto">
        <ServerOff className="w-6 h-6" />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl font-bold text-white">{title}</h2>
        <p className="text-sm text-muted leading-relaxed">
          {message ||
            `Unable to reach the OpenLens API at ${API_BASE_URL}. Start the backend stack or configure VITE_API_BASE_URL to point to a running API instance.`}
        </p>
      </div>
      <div className="bg-black/30 border border-white/10 rounded-lg p-3 text-left text-xs text-zinc-300 font-mono space-y-1">
        <div># Start backend locally via Docker Compose:</div>
        <div className="text-primary">docker-compose up</div>
        <div className="pt-1"># Or set VITE_API_BASE_URL in frontend/.env.local</div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-sm font-semibold transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
          {retrying ? 'Retrying...' : 'Retry Connection'}
        </button>
      )}
    </div>
  );
};
