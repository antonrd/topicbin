import { describe, expect, it } from 'vitest';
import { detectKind, isSaveableUrl, normalizeUrl } from '@/lib/url';

describe('normalizeUrl', () => {
  it('strips tracking params, www, protocol, trailing slash and plain anchors', () => {
    expect(
      normalizeUrl('https://www.example.com/post/?utm_source=x&utm_medium=y&fbclid=abc#comments'),
    ).toBe('example.com/post');
  });

  it('keeps meaningful params, sorted', () => {
    expect(normalizeUrl('https://example.com/search?q=dexie&page=2')).toBe(
      'example.com/search?page=2&q=dexie',
    );
    expect(normalizeUrl('https://example.com/search?page=2&q=dexie')).toBe(
      normalizeUrl('https://example.com/search?q=dexie&page=2'),
    );
  });

  it('keeps hash routes', () => {
    expect(normalizeUrl('https://app.example.com/#/inbox/42')).toBe('app.example.com/#/inbox/42');
    expect(normalizeUrl('https://app.example.com/#!/inbox')).toBe('app.example.com/#!/inbox');
  });

  it('treats http and https as the same page', () => {
    expect(normalizeUrl('http://example.com/a')).toBe(normalizeUrl('https://example.com/a'));
  });

  it('maps all YouTube URL shapes for a video to one key', () => {
    const key = normalizeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(normalizeUrl('https://youtu.be/dQw4w9WgXcQ?si=abc&t=42')).toBe(key);
    expect(normalizeUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10s&feature=share')).toBe(key);
    expect(normalizeUrl('https://www.youtube.com/watch?v=other')).not.toBe(key);
  });

  it('does not drop `t` on non-YouTube sites', () => {
    expect(normalizeUrl('https://example.com/?t=1')).toBe('example.com/?t=1');
  });

  it('returns invalid input trimmed', () => {
    expect(normalizeUrl('  not a url ')).toBe('not a url');
  });
});

describe('detectKind', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abc', 'video'],
    ['https://youtu.be/abc', 'video'],
    ['https://www.youtube.com/shorts/abc', 'video'],
    ['https://vimeo.com/123456', 'video'],
    ['https://www.youtube.com/@channel', 'article'],
    ['https://arxiv.org/pdf/2401.00001.pdf', 'pdf'],
    ['file:///Users/me/Downloads/manual.PDF', 'pdf'],
    ['https://docs.google.com/document/d/abc/edit', 'doc'],
    ['https://myteam.notion.site/Page-123', 'doc'],
    ['https://blog.example.com/2026/10/some-post', 'article'],
    ['https://example.com/', 'other'],
    ['garbage', 'other'],
  ])('%s → %s', (url, kind) => {
    expect(detectKind(url)).toBe(kind);
  });
});

describe('isSaveableUrl', () => {
  it('accepts web pages and files only', () => {
    expect(isSaveableUrl('https://example.com')).toBe(true);
    expect(isSaveableUrl('http://example.com')).toBe(true);
    expect(isSaveableUrl('file:///tmp/a.pdf')).toBe(true);
    expect(isSaveableUrl('chrome://newtab/')).toBe(false);
    expect(isSaveableUrl('chrome-extension://abc/dashboard.html')).toBe(false);
    expect(isSaveableUrl('about:blank')).toBe(false);
    expect(isSaveableUrl(undefined)).toBe(false);
  });
});
