import type { TaskKind } from './types';

const TRACKING_PARAMS = [
  /^utm_/,
  /^fbclid$/,
  /^gclid$/,
  /^dclid$/,
  /^msclkid$/,
  /^mc_(cid|eid)$/,
  /^igshid$/,
  /^ref_src$/,
  /^_hs(enc|mi)$/,
  /^mkt_tok$/,
  /^yclid$/,
];

// YouTube params that don't change which video it is.
const YOUTUBE_NOISE_PARAMS = new Set(['t', 'si', 'feature', 'pp', 'ab_channel', 'start']);

function isYouTubeHost(host: string) {
  return host === 'youtube.com' || host.endsWith('.youtube.com');
}

/**
 * Builds a dedup key for a URL. It is only used for comparing tasks, never for opening them,
 * so it may drop the protocol and other details.
 */
export function normalizeUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return raw.trim();
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return u.href;

  let host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');
  let path = u.pathname;
  const params = new URLSearchParams(u.search);

  if (host === 'youtu.be') {
    const id = path.slice(1).split('/')[0] ?? '';
    host = 'youtube.com';
    path = '/watch';
    params.set('v', id);
  }

  for (const key of [...params.keys()]) {
    if (TRACKING_PARAMS.some((re) => re.test(key))) params.delete(key);
    else if (isYouTubeHost(host) && YOUTUBE_NOISE_PARAMS.has(key)) params.delete(key);
  }
  params.sort();

  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  const query = params.toString();
  // Keep hash-based routes (#/foo, #!/foo), drop plain anchors.
  const hash = /^#!?\//.test(u.hash) ? u.hash : '';

  return `${host}${path}${query ? `?${query}` : ''}${hash}`;
}

export function detectKind(raw: string): TaskKind {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return 'other';
  }
  const host = u.hostname.replace(/^www\./, '');
  const path = u.pathname.toLowerCase();

  if (
    (isYouTubeHost(host) &&
      (path === '/watch' || path.startsWith('/shorts/') || path.startsWith('/live/'))) ||
    host === 'youtu.be' ||
    (host === 'vimeo.com' && /^\/\d+/.test(path)) ||
    (host.endsWith('twitch.tv') && path.startsWith('/videos/'))
  ) {
    return 'video';
  }
  if (path.endsWith('.pdf')) return 'pdf';
  if (
    host === 'docs.google.com' ||
    host === 'drive.google.com' ||
    host.endsWith('notion.so') ||
    host.endsWith('notion.site') ||
    host.endsWith('sharepoint.com') ||
    host === 'onedrive.live.com' ||
    host === 'paper.dropbox.com'
  ) {
    return 'doc';
  }
  if (u.protocol === 'file:') return 'other';
  return path === '/' || path === '' ? 'other' : 'article';
}

/** Only real web pages and local files are worth saving. */
export function isSaveableUrl(raw: string | undefined): raw is string {
  if (!raw) return false;
  try {
    const { protocol } = new URL(raw);
    return protocol === 'http:' || protocol === 'https:' || protocol === 'file:';
  } catch {
    return false;
  }
}

export function hostnameOf(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
}
