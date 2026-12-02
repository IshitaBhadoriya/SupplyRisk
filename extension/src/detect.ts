import type { Registry } from './types';

const GITHUB_ROOT_BLOCK = new Set([
  'settings',
  'orgs',
  'marketplace',
  'explore',
  'notifications',
  'issues',
  'pulls',
  'topics',
  'trending',
  'collections',
  'sponsors',
  'login',
  'signup',
  'features',
  'pricing',
  'enterprise',
]);

export interface DetectedPackage {
  registry: Registry;
  name: string;
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function detectPackage(href: string): DetectedPackage | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const parts = url.pathname.split('/').filter(Boolean).map(decodeSegment);
  const host = url.hostname.toLowerCase();

  if (host === 'github.com') {
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (!owner || !repo) return null;
    if (GITHUB_ROOT_BLOCK.has(owner.toLowerCase())) return null;
    return { registry: 'github', name: `${owner}/${repo}` };
  }

  if (host === 'www.npmjs.com') {
    if (parts[0] !== 'package' || parts.length < 2) return null;
    if (parts[1].startsWith('@')) {
      if (!parts[2] || parts[2] === 'v') return null;
      return { registry: 'npm', name: `${parts[1]}/${parts[2]}` };
    }
    if (parts[1] === 'v') return null;
    return { registry: 'npm', name: parts[1] };
  }

  if (host === 'pypi.org') {
    if (parts[0] !== 'project' || !parts[1]) return null;
    return { registry: 'pypi', name: parts[1] };
  }

  return null;
}
