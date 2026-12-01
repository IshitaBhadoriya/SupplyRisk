export function getScoreColor(score: number | null) {
  if (score === null) return 'text-muted';
  if (score >= 80) return 'text-success';
  if (score >= 50) return 'text-warning';
  return 'text-danger';
}

export function getScoreBg(score: number | null) {
  if (score === null) return 'bg-muted/10';
  if (score >= 80) return 'bg-success/10';
  if (score >= 50) return 'bg-warning/10';
  return 'bg-danger/10';
}

export function getScoreBorder(score: number | null) {
  if (score === null) return 'border-muted/20';
  if (score >= 80) return 'border-success/20';
  if (score >= 50) return 'border-warning/20';
  return 'border-danger/20';
}

export function getRiskTier(score: number | null) {
  if (score === null) return 'Unknown';
  if (score >= 80) return 'Low Risk';
  if (score >= 50) return 'Medium Risk';
  return 'High Risk';
}
