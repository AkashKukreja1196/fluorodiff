export interface CfEnv {
  GITHUB_READONLY_TOKEN?: string;
  CF_PAGES_COMMIT_SHA?: string;
}

export interface CfContext<E = CfEnv> {
  request: Request;
  env: E;
  waitUntil?: (promise: Promise<unknown>) => void;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: 'fluorodiff-web';
  version: string;
  commitSha: string;
  timestamp: string;
  inferenceCostUsd: 0;
  modes: {
    livePrScan: 'ready' | 'degraded_rate_limit';
    localJsonImport: 'ready';
  };
  githubProxy: {
    authenticated: boolean;
    quotaRemaining: number | null;
  };
}

let cachedQuota: { value: number | null; expiresAt: number } | null = null;

async function readCachedQuota(token?: string): Promise<number | null> {
  const now = Date.now();
  if (cachedQuota && cachedQuota.expiresAt > now) {
    return cachedQuota.value;
  }

  if (!token) {
    cachedQuota = { value: null, expiresAt: now + 60_000 };
    return null;
  }

  try {
    const res = await fetch('https://api.github.com/rate_limit', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'FluoroDiff-Edge-Health/1.0',
      },
    });
    if (!res.ok) {
      cachedQuota = { value: null, expiresAt: now + 60_000 };
      return null;
    }
    const data = (await res.json()) as { resources?: { core?: { remaining?: number } } };
    const remaining =
      typeof data.resources?.core?.remaining === 'number' ? data.resources.core.remaining : null;
    cachedQuota = { value: remaining, expiresAt: now + 60_000 };
    return remaining;
  } catch {
    cachedQuota = { value: null, expiresAt: now + 60_000 };
    return null;
  }
}

export async function onRequestGet(context: CfContext): Promise<Response> {
  const token = context.env?.GITHUB_READONLY_TOKEN;
  const authenticated = Boolean(token && token.length > 0);
  const quotaRemaining = await readCachedQuota(token);
  const rateLimited = quotaRemaining !== null && quotaRemaining < 25;

  const body: HealthResponse = {
    status: rateLimited ? 'degraded' : 'ok',
    service: 'fluorodiff-web',
    version: '1.0.0',
    commitSha: context.env?.CF_PAGES_COMMIT_SHA ?? 'local-dev',
    timestamp: new Date().toISOString(),
    inferenceCostUsd: 0,
    modes: {
      livePrScan: rateLimited ? 'degraded_rate_limit' : 'ready',
      localJsonImport: 'ready',
    },
    githubProxy: {
      authenticated,
      quotaRemaining,
    },
  };

  return new Response(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=30',
    },
  });
}
