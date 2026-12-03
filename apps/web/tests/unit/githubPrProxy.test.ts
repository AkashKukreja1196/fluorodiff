import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isLikelyBinaryContent,
  onRequestGet,
  parsePrUrl,
  resetRateLimitState,
} from '../../functions/api/github/pr';
import vercelHealthHandler from '../../api/health';

function makeJsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function makeTextResponse(text: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers },
  });
}

describe('Live PR GitHub URL validation', () => {
  it('accepts valid public GitHub PR URLs with optional trailing paths', () => {
    expect(parsePrUrl('https://github.com/acme/fluorodiff/pull/418')).toEqual({
      owner: 'acme',
      repo: 'fluorodiff',
      prNumber: 418,
    });
    expect(parsePrUrl('  https://github.com/my-org/repo.ts/pull/12/files  ')).toEqual({
      owner: 'my-org',
      repo: 'repo.ts',
      prNumber: 12,
    });
  });

  it('rejects non-GitHub, non-HTTPS, malformed, or non-PR URLs', () => {
    expect(parsePrUrl('http://github.com/acme/repo/pull/1')).toBeNull();
    expect(parsePrUrl('https://gitlab.com/acme/repo/pull/1')).toBeNull();
    expect(parsePrUrl('https://github.com/acme/repo/issues/42')).toBeNull();
    expect(parsePrUrl('https://github.com/acme/repo/pull/abc')).toBeNull();
    expect(parsePrUrl('https://github.com/acme/repo/pull/0')).toBeNull();
    expect(parsePrUrl('https://evil.example/https://github.com/acme/repo/pull/1')).toBeNull();
    expect(parsePrUrl('')).toBeNull();
  });
});

describe('isLikelyBinaryContent', () => {
  it('detects NUL bytes and application/octet-stream content types', () => {
    expect(isLikelyBinaryContent('hello\0world', 'text/plain')).toBe(true);
    expect(isLikelyBinaryContent('plain text', 'application/octet-stream')).toBe(true);
    expect(isLikelyBinaryContent('export const ok = true;\n', 'text/plain; charset=utf-8')).toBe(false);
  });
});

describe('Live PR GitHub Edge Proxy response handling', () => {
  const originalFetch = globalThis.fetch;
  const originalCaches = (globalThis as unknown as { caches?: unknown }).caches;
  const originalToken = process.env.GITHUB_READONLY_TOKEN;

  beforeEach(() => {
    resetRateLimitState();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalCaches === undefined) {
      delete (globalThis as unknown as { caches?: unknown }).caches;
    } else {
      (globalThis as unknown as { caches?: unknown }).caches = originalCaches;
    }
    if (originalToken === undefined) {
      delete process.env.GITHUB_READONLY_TOKEN;
    } else {
      process.env.GITHUB_READONLY_TOKEN = originalToken;
    }
    vi.restoreAllMocks();
  });

  it('returns 400 INVALID_PR_URL when url query param is invalid', async () => {
    const res = await onRequestGet({
      request: new Request('https://fluorodiff.dev/api/github/pr?url=https://example.com/not-a-pr'),
      env: {},
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; fallbackRecommended: boolean };
    expect(body.error).toBe('INVALID_PR_URL');
    expect(body.fallbackRecommended).toBe(true);
  });

  it('returns 503 GITHUB_RATE_LIMITED with fallbackRecommended on 403/429 from GitHub', async () => {
    globalThis.fetch = vi.fn(async () =>
      makeJsonResponse({ message: 'API rate limit exceeded' }, 403, { 'Retry-After': '45' }),
    );

    const res = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/7',
      ),
      env: {},
    });

    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('45');
    const body = (await res.json()) as {
      error: string;
      message: string;
      retryAfterSec: number;
      fallbackRecommended: boolean;
    };
    expect(body.error).toBe('GITHUB_RATE_LIMITED');
    expect(body.message).toContain('node packages/cli/dist/index.js scan --json > fluororeport.json');
    expect(body.message.toLowerCase()).not.toContain('curated fixtures');
    expect(body.retryAfterSec).toBe(45);
    expect(body.fallbackRecommended).toBe(true);
  });

  it('distinguishes fetch_failed from binary in skippedFiles', async () => {
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/pulls/42')) {
        return makeJsonResponse({
          title: 'Test PR',
          html_url: 'https://github.com/acme/app/pull/42',
          user: { login: 'alice' },
          base: { sha: 'base-sha-1' },
          head: { sha: 'head-sha-1' },
        });
      }
      if (url.includes('/pulls/42/files')) {
        return makeJsonResponse([
          { filename: 'src/ok.ts', status: 'modified', patch: '@@ -1 +1 @@\n+export const a = 1;' },
          { filename: 'src/missing.ts', status: 'modified', patch: '@@ -1 +1 @@\n+export const b = 2;' },
          { filename: 'src/binary.ts', status: 'added', patch: '' },
        ]);
      }
      if (url.includes('/contents/src/ok.ts')) {
        return makeTextResponse('export const a = 1;\n');
      }
      if (url.includes('/contents/src/missing.ts')) {
        return makeJsonResponse({ message: 'Not Found' }, 404);
      }
      if (url.includes('/contents/src/binary.ts')) {
        return makeTextResponse('binary\0payload', 200);
      }
      if (url.includes('/contents/.kiro/specs')) {
        return makeJsonResponse({ message: 'Not Found' }, 404);
      }
      return makeJsonResponse({ message: 'Unexpected URL' }, 404);
    });

    const res = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/42',
      ),
      env: {},
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      files: Array<{ path: string }>;
      limits: { skippedFiles: Array<{ path: string; reason: string }> };
    };

    expect(body.files.map((f) => f.path)).toEqual(['src/ok.ts']);
    expect(body.limits.skippedFiles).toEqual([
      { path: 'src/binary.ts', reason: 'binary' },
      { path: 'src/missing.ts', reason: 'fetch_failed' },
    ]);
  });

  it('validates headSha on cached entries so updated PR heads are never served stale', async () => {
    const cacheStore = new Map<string, Response>();
    const mockCache = {
      match: vi.fn(async (req: Request) => {
        const stored = cacheStore.get(req.url);
        return stored ? stored.clone() : undefined;
      }),
      put: vi.fn(async (req: Request, res: Response) => {
        cacheStore.set(req.url, res.clone());
      }),
    };
    (globalThis as unknown as { caches: { default: typeof mockCache } }).caches = {
      default: mockCache,
    };

    let currentHeadSha = 'sha-v1';
    let filesFetchCount = 0;

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

      if (url.endsWith('/pulls/99')) {
        return makeJsonResponse({
          title: `PR at ${currentHeadSha}`,
          html_url: 'https://github.com/acme/app/pull/99',
          user: { login: 'bob' },
          base: { sha: 'base-sha' },
          head: { sha: currentHeadSha },
        });
      }
      if (url.includes('/pulls/99/files')) {
        filesFetchCount += 1;
        return makeJsonResponse([
          { filename: 'src/index.ts', status: 'modified', patch: '@@ -1 +1 @@\n+export const x = 1;' },
        ]);
      }
      if (url.includes('/contents/src/index.ts')) {
        return makeTextResponse(`export const sha = '${currentHeadSha}';\n`);
      }
      if (url.includes('/contents/.kiro/specs')) {
        return makeJsonResponse({ message: 'Not Found' }, 404);
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    // 1st request for sha-v1 -> cache MISS
    const res1 = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/99',
      ),
      env: {},
    });
    expect(res1.status).toBe(200);
    expect(res1.headers.get('X-FluoroDiff-Cache')).toBe('MISS');
    const body1 = (await res1.json()) as { pr: { headSha: string }; cache: { hit: boolean } };
    expect(body1.pr.headSha).toBe('sha-v1');
    expect(body1.cache.hit).toBe(false);
    expect(filesFetchCount).toBe(1);

    // 2nd request for same sha-v1 -> cache HIT (does not re-fetch /files)
    const res2 = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/99',
      ),
      env: {},
    });
    expect(res2.status).toBe(200);
    expect(res2.headers.get('X-FluoroDiff-Cache')).toBe('HIT');
    const body2 = (await res2.json()) as { pr: { headSha: string }; cache: { hit: boolean } };
    expect(body2.pr.headSha).toBe('sha-v1');
    expect(body2.cache.hit).toBe(true);
    expect(filesFetchCount).toBe(1);

    // PR head updates to sha-v2 -> cache MISS (never serves stale sha-v1)
    currentHeadSha = 'sha-v2';
    const res3 = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/99',
      ),
      env: {},
    });
    expect(res3.status).toBe(200);
    expect(res3.headers.get('X-FluoroDiff-Cache')).toBe('MISS');
    const body3 = (await res3.json()) as { pr: { headSha: string }; cache: { hit: boolean } };
    expect(body3.pr.headSha).toBe('sha-v2');
    expect(body3.cache.hit).toBe(false);
    expect(filesFetchCount).toBe(2);
  });

  it('Vercel /api/health forwards GITHUB_READONLY_TOKEN to report githubProxy.authenticated accurately', async () => {
    globalThis.fetch = vi.fn(async () =>
      makeJsonResponse({ resources: { core: { remaining: 4999 } } }),
    );
    process.env.GITHUB_READONLY_TOKEN = 'ghp_test_readonly_token';

    const res = await vercelHealthHandler(new Request('https://fluorodiff.dev/api/health'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      modes: { livePrScan: string; localJsonImport: string };
      githubProxy: { authenticated: boolean; quotaRemaining: number | null };
    };
    expect(body.modes).toEqual({
      livePrScan: 'ready',
      localJsonImport: 'ready',
    });
    expect(body.githubProxy.authenticated).toBe(true);
  });

  it('forwards optional X-GitHub-Token header without writing into shared edge cache and handles 401 cleanly', async () => {
    const cachePut = vi.fn();
    (globalThis as unknown as { caches: { default: { match: unknown; put: unknown } } }).caches = {
      default: {
        match: vi.fn(async () => undefined),
        put: cachePut,
      },
    };

    let receivedAuth: string | null = null;
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      receivedAuth = new Headers(init?.headers).get('Authorization');
      if (url.endsWith('/pulls/55')) {
        return makeJsonResponse({
          title: 'Token PR',
          html_url: 'https://github.com/acme/app/pull/55',
          user: { login: 'carol' },
          base: { sha: 'b55' },
          head: { sha: 'h55' },
        });
      }
      if (url.includes('/pulls/55/files')) {
        return makeJsonResponse([]);
      }
      return makeJsonResponse({ message: 'Not Found' }, 404);
    });

    const okRes = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/55',
        { headers: { 'X-GitHub-Token': 'ghp_user_readonly' } },
      ),
      env: {},
    });
    expect(okRes.status).toBe(200);
    expect(receivedAuth).toBe('Bearer ghp_user_readonly');
    expect(okRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(cachePut).not.toHaveBeenCalled();

    // 401 invalid token response
    globalThis.fetch = vi.fn(async () => makeJsonResponse({ message: 'Bad credentials' }, 401));
    const badRes = await onRequestGet({
      request: new Request(
        'https://fluorodiff.dev/api/github/pr?url=https://github.com/acme/app/pull/56',
        { headers: { 'X-GitHub-Token': 'ghp_bad' } },
      ),
      env: {},
    });
    expect(badRes.status).toBe(401);
    const badBody = (await badRes.json()) as { error: string };
    expect(badBody.error).toBe('INVALID_GITHUB_TOKEN');
  });
});
