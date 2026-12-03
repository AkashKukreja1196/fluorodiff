import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearDirectPrCache,
  fetchPublicPrAuto,
  fetchPublicPrDirectlyFromGitHub,
  getDirectPrCacheKey,
  GitHubDirectClientError,
  isGitHubDirectClientError,
  parseDirectPrUrl,
  type DirectPrCacheEntry,
} from '../../src/api/githubDirectClient';

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  public get length(): number {
    return this.store.size;
  }
  public clear(): void {
    this.store.clear();
  }
  public getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  public key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  public removeItem(key: string): void {
    this.store.delete(key);
  }
  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

function makeJsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function makeTextResponse(
  text: string,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers },
  });
}

describe('parseDirectPrUrl', () => {
  it('parses valid public GitHub PR URLs and strips trailing segments', () => {
    expect(parseDirectPrUrl('https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1')).toEqual({
      owner: 'AkashKukreja1196',
      repo: 'fluorodiff-demo-target',
      prNumber: 1,
    });
    expect(parseDirectPrUrl('  https://github.com/org/repo.ts/pull/42/files  ')).toEqual({
      owner: 'org',
      repo: 'repo.ts',
      prNumber: 42,
    });
  });

  it('rejects malformed, non-GitHub, non-HTTPS, and zero PR numbers', () => {
    expect(parseDirectPrUrl('')).toBeNull();
    expect(parseDirectPrUrl('http://github.com/a/b/pull/1')).toBeNull();
    expect(parseDirectPrUrl('https://gitlab.com/a/b/pull/1')).toBeNull();
    expect(parseDirectPrUrl('https://github.com/a/b/issues/1')).toBeNull();
    expect(parseDirectPrUrl('https://github.com/a/b/pull/0')).toBeNull();
  });
});

describe('fetchPublicPrDirectlyFromGitHub', () => {
  const originalFetch = globalThis.fetch;
  const originalSessionDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const originalLocalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalWindow = (globalThis as unknown as { window?: unknown }).window;

  let sessionMock: MemoryStorage;
  let localMock: MemoryStorage;

  beforeEach(() => {
    sessionMock = new MemoryStorage();
    localMock = new MemoryStorage();
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: sessionMock,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: localMock,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalSessionDescriptor) {
      Object.defineProperty(globalThis, 'sessionStorage', originalSessionDescriptor);
    } else {
      delete (globalThis as unknown as { sessionStorage?: Storage }).sessionStorage;
    }
    if (originalLocalDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalDescriptor);
    } else {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    }
    if (originalWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window: unknown }).window = originalWindow;
    }
    vi.restoreAllMocks();
  });

  it('throws GitHubDirectClientError INVALID_PR_URL for invalid URLs', async () => {
    try {
      await fetchPublicPrDirectlyFromGitHub('https://example.com/not-a-pr');
      expect.unreachable('Expected INVALID_PR_URL');
    } catch (err) {
      expect(isGitHubDirectClientError(err)).toBe(true);
      expect((err as GitHubDirectClientError).code).toBe('INVALID_PR_URL');
      expect((err as GitHubDirectClientError).rateLimited).toBe(false);
    }
  });

  it('fetches headContent + baseContent for modified/renamed/added files, probes .kiro/specs, and caches with headSha metadata', async () => {
    const seenUrls: string[] = [];
    const seenAuthHeaders: Array<{ url: string; auth: string | null }> = [];

    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      seenUrls.push(url);
      const headersObj = new Headers(init?.headers);
      seenAuthHeaders.push({ url, auth: headersObj.get('Authorization') });

      if (url === 'https://api.github.com/repos/acme/app/pulls/12') {
        return makeJsonResponse({
          title: 'feat: harden webhook',
          html_url: 'https://github.com/acme/app/pull/12',
          user: { login: 'dev' },
          base: { sha: 'base-sha-111' },
          head: { sha: 'head-sha-222' },
        });
      }
      if (url === 'https://api.github.com/repos/acme/app/pulls/12/files?per_page=100') {
        return makeJsonResponse([
          {
            filename: 'src/modified.ts',
            status: 'modified',
            patch: '@@ -1,2 +1,2 @@\n-export const v = 1;\n+export const v = 2;\n export const ok = true;',
          },
          {
            filename: 'src/added.ts',
            status: 'added',
            patch: '@@ -0,0 +1,1 @@\n+export const added = true;',
          },
          {
            filename: 'src/renamed.ts',
            previous_filename: 'src/oldName.ts',
            status: 'renamed',
            patch: '@@ -1,1 +1,1 @@\n-export const r = 1;\n+export const r = 2;',
          },
          {
            filename: 'src/removed.ts',
            status: 'removed',
            patch: '',
          },
          {
            filename: 'README.md',
            status: 'modified',
            patch: '',
          },
        ]);
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/head-sha-222/src/modified.ts') {
        return makeTextResponse('export const v = 2;\nexport const ok = true;\n');
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/base-sha-111/src/modified.ts') {
        return makeTextResponse('export const v = 1;\nexport const ok = true;\n');
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/head-sha-222/src/added.ts') {
        return makeTextResponse('export const added = true;\n');
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/head-sha-222/src/renamed.ts') {
        return makeTextResponse('export const r = 2;\n');
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/base-sha-111/src/oldName.ts') {
        return makeTextResponse('export const r = 1;\n');
      }
      if (url === 'https://api.github.com/repos/acme/app/contents/.kiro/specs?ref=head-sha-222') {
        return makeJsonResponse([
          { type: 'file', path: '.kiro/specs/fluorodiff-contract.json', size: 120 },
        ]);
      }
      if (url === 'https://raw.githubusercontent.com/acme/app/head-sha-222/.kiro/specs/fluorodiff-contract.json') {
        return makeTextResponse('{"scope":{"allowed":["src/**"]}}');
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const token = 'github_pat_memory_only_12345';
    const first = await fetchPublicPrDirectlyFromGitHub(
      'https://github.com/acme/app/pull/12',
      token,
    );

    expect(first.pr.headSha).toBe('head-sha-222');
    expect(first.pr.baseSha).toBe('base-sha-111');
    expect(first.cache.hit).toBe(false);
    expect(first.cache.headSha).toBe('head-sha-222');
    expect(first.cache.source).toBe('github-direct');
    expect(first.files.map((f) => f.path)).toEqual([
      'src/added.ts',
      'src/modified.ts',
      'src/renamed.ts',
    ]);

    const addedFile = first.files.find((f) => f.path === 'src/added.ts')!;
    const modFile = first.files.find((f) => f.path === 'src/modified.ts')!;
    const renFile = first.files.find((f) => f.path === 'src/renamed.ts')!;
    expect(addedFile.baseContent).toBe('');
    expect(modFile.baseContent).toBe('export const v = 1;\nexport const ok = true;\n');
    expect(renFile.baseContent).toBe('export const r = 1;\n');
    expect(first.kiroSpecs).toEqual([
      { path: '.kiro/specs/fluorodiff-contract.json', content: '{"scope":{"allowed":["src/**"]}}' },
    ]);

    // Token must be sent to api.github.com (including .kiro/specs probe) but NEVER to raw.githubusercontent.com
    for (const entry of seenAuthHeaders) {
      if (entry.url.startsWith('https://api.github.com/')) {
        expect(entry.auth).toBe(`Bearer ${token}`);
      }
      if (entry.url.startsWith('https://raw.githubusercontent.com/')) {
        expect(entry.auth).toBeNull();
      }
    }

    // Token must NEVER be persisted to localStorage or sessionStorage
    expect(localMock.length).toBe(0);
    const cacheKey = getDirectPrCacheKey('acme', 'app', 12);
    const rawStored = sessionMock.getItem(cacheKey);
    expect(rawStored).not.toBeNull();
    expect(rawStored!).not.toContain(token);
    const parsedCache = JSON.parse(rawStored!) as DirectPrCacheEntry;
    expect(parsedCache.version).toBe(2);
    expect(parsedCache.headSha).toBe('head-sha-222');
    expect(parsedCache.baseSha).toBe('base-sha-111');

    // Second call hits sessionStorage cache without making any network requests
    const fetchCountBefore = seenUrls.length;
    const second = await fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/12');
    expect(seenUrls.length).toBe(fetchCountBefore);
    expect(second.cache.hit).toBe(true);
    expect(second.cache.headSha).toBe('head-sha-222');
    expect(second.files).toHaveLength(3);
  });

  it('falls back cleanly to patch-based baseContent reconstruction when raw baseSha fetch fails', async () => {
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/pulls/5')) {
        return makeJsonResponse({
          title: 'Fallback test',
          base: { sha: 'missing-base-sha' },
          head: { sha: 'head-sha-5' },
        });
      }
      if (url.includes('/pulls/5/files')) {
        return makeJsonResponse([
          {
            filename: 'src/calc.ts',
            status: 'modified',
            patch: '@@ -1,2 +1,2 @@\n-export const total = 10;\n+export const total = 20;\n export const tax = 1;',
          },
        ]);
      }
      if (url.includes('/head-sha-5/src/calc.ts')) {
        return makeTextResponse('export const total = 20;\nexport const tax = 1;');
      }
      // base-sha fetch returns 404 -> must reconstruct from patch
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const result = await fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/5');
    expect(result.files).toHaveLength(1);
    expect(result.files[0]!.headContent).toBe('export const total = 20;\nexport const tax = 1;');
    expect(result.files[0]!.baseContent).toBe('export const total = 10;\nexport const tax = 1;');
  });

  it('evicts corrupt or mismatched-headSha sessionStorage cache entries and refetches fresh data', async () => {
    const cacheKey = getDirectPrCacheKey('acme', 'app', 7);
    sessionMock.setItem(
      cacheKey,
      JSON.stringify({
        version: 2,
        savedAt: Date.now(),
        headSha: 'sha-mismatch',
        baseSha: 'b',
        pr: { owner: 'acme', repo: 'app', number: 7 },
        payload: {
          pr: { owner: 'acme', repo: 'app', number: 7, title: 'Stale', url: '', baseSha: 'b', headSha: 'sha-other', author: 'a' },
          files: [],
          kiroSpecs: [],
          limits: { maxFiles: 25, truncated: false, totalMatchingFiles: 0, skippedFiles: [] },
          cache: { hit: false, fetchedAt: '' },
        },
      }),
    );

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/pulls/7')) {
        return makeJsonResponse({ title: 'Fresh PR', base: { sha: 'b1' }, head: { sha: 'sha-fresh' } });
      }
      if (url.includes('/pulls/7/files')) {
        return makeJsonResponse([]);
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const res = await fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/7');
    expect(res.cache.hit).toBe(false);
    expect(res.pr.headSha).toBe('sha-fresh');

    clearDirectPrCache('https://github.com/acme/app/pull/7');
    expect(sessionMock.getItem(cacheKey)).toBeNull();
  });

  it('maps 403/429 rate limits, 401 bad PAT, 404 not found, 500 unavailable, and network failures gracefully', async () => {
    // 1. 403 rate limit with Retry-After
    globalThis.fetch = vi.fn(async () =>
      makeJsonResponse({ message: 'API rate limit exceeded' }, 403, { 'Retry-After': '90' }),
    );
    await expect(
      fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/101'),
    ).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      rateLimited: true,
      retryAfterSec: 90,
      status: 403,
    });

    // 2. 401 unauthorized token
    globalThis.fetch = vi.fn(async () => makeJsonResponse({ message: 'Bad credentials' }, 401));
    await expect(
      fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/102', 'bad_token'),
    ).rejects.toMatchObject({
      code: 'UNAUTHORIZED_TOKEN',
      rateLimited: false,
      status: 401,
    });

    // 3. 404 not found
    globalThis.fetch = vi.fn(async () => makeJsonResponse({ message: 'Not Found' }, 404));
    await expect(
      fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/103'),
    ).rejects.toMatchObject({
      code: 'PR_NOT_FOUND',
      rateLimited: false,
      status: 404,
    });

    // 4. 502 GitHub unavailable
    globalThis.fetch = vi.fn(async () => makeJsonResponse({ message: 'Bad Gateway' }, 502));
    await expect(
      fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/104'),
    ).rejects.toMatchObject({
      code: 'GITHUB_UNAVAILABLE',
      rateLimited: true,
      status: 502,
    });

    // 5. Network failure
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/105'),
    ).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      rateLimited: true,
    });
  });

  it('skips binary, minified, oversized, and fetch_failed files cleanly without aborting the PR', async () => {
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith('/pulls/20')) {
        return makeJsonResponse({ title: 'Edge cases', base: { sha: 'b' }, head: { sha: 'h' } });
      }
      if (url.includes('/pulls/20/files')) {
        return makeJsonResponse([
          { filename: 'src/good.ts', status: 'added', patch: '' },
          { filename: 'src/bin.ts', status: 'added', patch: '' },
          { filename: 'src/min.js', status: 'added', patch: '' },
          { filename: 'src/big.ts', status: 'added', patch: '' },
          { filename: 'src/miss.ts', status: 'added', patch: '' },
        ]);
      }
      if (url.endsWith('/src/good.ts')) return makeTextResponse('export const ok = 1;\n');
      if (url.endsWith('/src/bin.ts')) return makeTextResponse('abc\0def');
      if (url.endsWith('/src/min.js')) return makeTextResponse('x'.repeat(400));
      if (url.endsWith('/src/big.ts')) return makeTextResponse(`${'a'.repeat(50)}\n`.repeat(6000));
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const res = await fetchPublicPrDirectlyFromGitHub('https://github.com/acme/app/pull/20');
    expect(res.files.map((f) => f.path)).toEqual(['src/good.ts']);
    expect(res.limits.skippedFiles).toEqual([
      { path: 'src/big.ts', reason: 'oversized' },
      { path: 'src/bin.ts', reason: 'binary' },
      { path: 'src/min.js', reason: 'minified' },
      { path: 'src/miss.ts', reason: 'fetch_failed' },
    ]);
  });

  it('fetchPublicPrAuto skips /api/github/pr on *.github.io and falls back when proxy returns HTML', async () => {
    const calledUrls: string[] = [];
    (globalThis as unknown as { window: { location: { hostname: string } } }).window = {
      location: { hostname: 'akashkukreja1196.github.io' },
    };

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.endsWith('/pulls/1')) {
        return makeJsonResponse({ title: 'GH Pages PR', base: { sha: 'b' }, head: { sha: 'h1' } });
      }
      if (url.includes('/pulls/1/files')) {
        return makeJsonResponse([]);
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const ghPagesRes = await fetchPublicPrAuto('https://github.com/acme/demo/pull/1');
    expect(ghPagesRes.pr.title).toBe('GH Pages PR');
    expect(calledUrls.some((u) => u.includes('/api/github/pr'))).toBe(false);

    // Now simulate localhost where /api/github/pr returns HTML 404 -> falls back to direct GitHub
    (globalThis as unknown as { window: { location: { hostname: string } } }).window = {
      location: { hostname: 'localhost' },
    };
    calledUrls.length = 0;
    clearDirectPrCache();

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calledUrls.push(url);
      if (url.startsWith('/api/github/pr')) {
        return new Response('<html>404</html>', {
          status: 404,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      if (url.endsWith('/pulls/1')) {
        return makeJsonResponse({ title: 'Fallback PR', base: { sha: 'b' }, head: { sha: 'h2' } });
      }
      if (url.includes('/pulls/1/files')) {
        return makeJsonResponse([]);
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const fallbackRes = await fetchPublicPrAuto('https://github.com/acme/demo/pull/1');
    expect(fallbackRes.pr.title).toBe('Fallback PR');
    expect(calledUrls[0]).toContain('/api/github/pr');
    expect(calledUrls.some((u) => u.startsWith('https://api.github.com/'))).toBe(true);
  });
});
