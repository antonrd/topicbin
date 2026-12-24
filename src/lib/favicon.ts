const MAX_BYTES = 64 * 1024;

/**
 * Turns the current tab's favicon into a `data:` URL so it can be stored with the task. The
 * dashboard then shows icons without contacting any website (and without the `favicon`
 * permission). Fetching works while `activeTab` is granted for the tab's site, so icons served
 * from another site are not even requested: the browser would block them (CORS) and log an error
 * on the extension. Those, and anything slow or large, get a letter instead.
 */
export async function captureFavicon(
  favIconUrl: string | undefined,
  pageUrl: string | undefined,
): Promise<string | undefined> {
  if (!favIconUrl) return undefined;
  if (favIconUrl.startsWith('data:image/')) {
    return favIconUrl.length <= MAX_BYTES * 1.4 ? favIconUrl : undefined;
  }
  if (!/^https?:/.test(favIconUrl) || !sameOrigin(favIconUrl, pageUrl)) return undefined;
  try {
    const res = await fetch(favIconUrl, {
      credentials: 'omit',
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return undefined;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES) return undefined;
    const type = imageType(res.headers.get('content-type'), favIconUrl);
    if (!type) return undefined;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return undefined;
  }
}

function imageType(contentType: string | null, url: string): string | undefined {
  const type = contentType?.split(';')[0]?.trim().toLowerCase();
  if (type?.startsWith('image/')) return type;
  // Some servers send .ico files without a proper type.
  if (/\.ico(\?|$)/i.test(url)) return 'image/x-icon';
  return undefined;
}

function sameOrigin(a: string, b: string | undefined): boolean {
  try {
    return !!b && new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}
