import type { HistoryPoint, RiskTier, Trend } from './types';

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

export function riskTier(score: number | null): RiskTier {
  if (score === null) return 'Unscored';
  if (score >= 80) return 'Low Risk';
  if (score >= 50) return 'Moderate Risk';
  if (score >= 25) return 'High Risk';
  return 'Critical Risk';
}

export function tierPalette(score: number | null): { fg: string; bg: string; border: string } {
  if (score === null) {
    return { fg: '#a1a1aa', bg: 'rgba(113,113,122,0.14)', border: 'rgba(161,161,170,0.4)' };
  }
  if (score >= 80) {
    return { fg: '#34d399', bg: 'rgba(16,185,129,0.14)', border: 'rgba(52,211,153,0.45)' };
  }
  if (score >= 50) {
    return { fg: '#fbbf24', bg: 'rgba(245,158,11,0.14)', border: 'rgba(251,191,36,0.45)' };
  }
  return { fg: '#fb7185', bg: 'rgba(244,63,94,0.14)', border: 'rgba(251,113,133,0.5)' };
}

export function trendFromDelta(delta: number): Trend {
  if (delta >= 1) return 'up';
  if (delta <= -1) return 'down';
  return 'flat';
}

export function trendArrow(trend: Trend): string {
  if (trend === 'up') return '↑';
  if (trend === 'down') return '↓';
  return '→';
}

export function seriesFromHistory(history: HistoryPoint[]): { series: number[]; trend: Trend } {
  const dated = history
    .map((point) => ({
      score: clampScore(point.score),
      at: Date.parse(point.scored_at),
    }))
    .filter((point) => Number.isFinite(point.at))
    .sort((a, b) => a.at - b.at);

  if (!dated.length) {
    return { series: [], trend: 'flat' };
  }

  const newest = dated[dated.length - 1];
  const cutoff = newest.at - 180 * 24 * 60 * 60 * 1000;
  const windowed = dated.filter((point) => point.at >= cutoff);
  const source = windowed.length ? windowed : dated.slice(-6);
  const series = source.slice(-6).map((point) => point.score);

  const target = newest.at - 30 * 24 * 60 * 60 * 1000;
  let baseline = dated[0];
  for (let i = dated.length - 1; i >= 0; i -= 1) {
    if (dated[i].at <= target) {
      baseline = dated[i];
      break;
    }
  }
  return { series, trend: trendFromDelta(newest.score - baseline.score) };
}

export function maintainerStats(contributors: { commit_count: number }[]): {
  busFactor: number | null;
  topPct: number | null;
} {
  const total = contributors.reduce((sum, contributor) => sum + Math.max(0, contributor.commit_count || 0), 0);
  if (!contributors.length || total <= 0) {
    return { busFactor: null, topPct: null };
  }
  const sorted = [...contributors].sort((a, b) => b.commit_count - a.commit_count);
  const topPct = Math.round((sorted[0].commit_count / total) * 100);
  let accumulated = 0;
  let busFactor = 0;
  for (const contributor of sorted) {
    busFactor += 1;
    accumulated += contributor.commit_count;
    if (accumulated / total >= 0.5) break;
  }
  return { busFactor: Math.max(1, busFactor), topPct };
}

export function avgPatchDays(
  advisories: { published_at?: string | null; patched_at?: string | null }[],
): number | null {
  const gaps: number[] = [];
  for (const advisory of advisories) {
    if (!advisory.published_at || !advisory.patched_at) continue;
    const published = Date.parse(advisory.published_at);
    const patched = Date.parse(advisory.patched_at);
    if (!Number.isFinite(published) || !Number.isFinite(patched)) continue;
    const days = (patched - published) / 86400000;
    if (days >= 0) gaps.push(days);
  }
  if (!gaps.length) return null;
  return Math.round(gaps.reduce((sum, days) => sum + days, 0) / gaps.length);
}

export function dashboardUrl(base: string, registry: string, name: string): string {
  const root = base.replace(/\/+$/, '');
  return `${root}/package/${registry}/${encodeURIComponent(name)}`;
}
