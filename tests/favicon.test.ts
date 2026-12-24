import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureFavicon } from '@/lib/favicon';

function respond(
  body: Uint8Array<ArrayBuffer> | null,
  init: { status?: number; type?: string } = {},
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(body, {
          status: init.status ?? 200,
          headers: init.type ? { 'content-type': init.type } : {},
        }),
    ),
  );
}

const PAGE = 'https://example.com/some/article';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('captureFavicon', () => {
  it('does not request icons from another site (they would be blocked and logged as errors)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    expect(
      await captureFavicon(
        'https://developer-blogs.nvidia.com/favicon.ico',
        'https://developer.nvidia.com/blog/x',
      ),
    ).toBeUndefined();
    expect(await captureFavicon('https://example.com/favicon.ico', undefined)).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('turns a fetched icon into a data: URL', async () => {
    respond(new Uint8Array([137, 80, 78, 71]), { type: 'image/png' });
    expect(await captureFavicon('https://example.com/favicon.png', PAGE)).toBe(
      'data:image/png;base64,iVBORw==',
    );
  });

  it('accepts .ico files served without an image type', async () => {
    respond(new Uint8Array([0, 0, 1, 0]));
    expect(await captureFavicon('https://example.com/favicon.ico', PAGE)).toBe(
      'data:image/x-icon;base64,AAABAA==',
    );
  });

  it('keeps existing data: URLs and ignores non-web URLs', async () => {
    expect(await captureFavicon('data:image/svg+xml;base64,PHN2Zy8+', PAGE)).toBe(
      'data:image/svg+xml;base64,PHN2Zy8+',
    );
    expect(await captureFavicon('chrome://favicon/x', PAGE)).toBeUndefined();
    expect(await captureFavicon(undefined, PAGE)).toBeUndefined();
  });

  it('gives up on errors, non-images and large files', async () => {
    respond(null, { status: 404 });
    expect(await captureFavicon('https://example.com/favicon.png', PAGE)).toBeUndefined();
    respond(new Uint8Array(new TextEncoder().encode('<html>')), { type: 'text/html' });
    expect(await captureFavicon('https://example.com/icon', PAGE)).toBeUndefined();
    respond(new Uint8Array(70 * 1024), { type: 'image/png' });
    expect(await captureFavicon('https://example.com/big.png', PAGE)).toBeUndefined();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    expect(await captureFavicon('https://example.com/favicon.png', PAGE)).toBeUndefined();
  });
});
