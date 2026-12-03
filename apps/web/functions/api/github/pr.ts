import type { CfContext } from '../health';

const MAX_FILES = 25;
const MAX_SINGLE_FILE_BYTES = 250 * 1024;
const MAX_TOTAL_PAYLOAD_BYTES = 2_500_000;
const MAX_AVG_LINE_LENGTH = 300;
const MAX_KIRO_SPEC_FILES = 10;
const MAX_KIRO_SPEC_TOTAL_BYTES = 100 * 1024;
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQUESTS = 20;

const TS_JS_EXT_RE = /\.(ts|tsx|js|jsx|mts|cts)$/i;
export const PR_URL_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:\/.*)?$/;

export interface ParsedPrUrl {
  owner: string;
  repo: string;
  prNumber: number;
}

export function parsePrUrl(rawUrl: string): ParsedPrUrl | null {
  const match = rawUrl.trim().match(PR_URL_RE);
  if (!match) return null;
  const owner = match[1]!;
  const repo = match[2]!;
  const prNumber = Number.parseInt(match[3]!, 10);
  if (!Number.isFinite(prNumber) || prNumber <= 0) return null;
  return { owner, repo, prNumber };
}

export function isLikelyBinaryContent(content: string, contentType?: string | null): boolean {
  if (contentType && /^application\/octet-stream\b/i.test(contentType.trim())) {
    return true;
  }
  return content.includes('\0');
}

export type SkippedFileReason =
  | 'oversized'
  | 'minified'
  | 'binary'
  | 'cap_reached'
  | 'fetch_failed';

const ipHitLog = new Map<string, number[]>();

export function resetRateLimitState(): void {
  ipHitLog.clear();
}

interface GitHubPrMeta {
  title: string;
  html_url: string;
  user?: { login?: string };
  base?: { sha?: string };
  head?: { sha?: string };
}

interface GitHubPrFile {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed' | string;
  patch?: string;
}

interface GitHubContentItem {
  type: 'file' | 'dir';
  path: string;
  size?: number;
  download_url?: string | null;
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - IP_WINDOW_MS;
  const existing = (ipHitLog.get(ip) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= IP_MAX_REQUESTS) {
    ipHitLog.set(ip, existing);
    return false;
  }
  existing.push(now);
  ipHitLog.set(ip, existing);
  return true;
}

function jsonResponse(body: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

function isMinified(text: string): boolean {
  const lines = text.split('\n');
  if (lines.length === 0) return false;
  return text.length / lines.length > MAX_AVG_LINE_LENGTH;
}

function normalizeStatus(status: string): 'added' | 'modified' | 'removed' | 'renamed' {
  if (status === 'added' || status === 'modified' || status === 'removed' || status === 'renamed') {
    return status;
  }
  return 'modified';
}

function buildGithubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'FluoroDiff-Edge-Proxy/1.0',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

type RawFileFetchResult =
  | { ok: true; content: string; isBinary: boolean }
  | { ok: false; status: number };

async function fetchRawFile(
  owner: string,
  repo: string,
  sha: string,
  filePath: string,
  headers: Record<string, string>,
): Promise<RawFileFetchResult> {
  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  try {
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(sha)}`,
      {
        headers: {
          ...headers,
          Accept: 'application/vnd.github.raw+json',
        },
      },
    );
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const content = await res.text();
    const contentType = res.headers?.get?.('content-type') ?? null;
    return { ok: true, content, isBinary: isLikelyBinaryContent(content, contentType) };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function probeKiroSpecs(
  owner: string,
  repo: string,
  headSha: string,
  headers: Record<string, string>,
): Promise<Array<{ path: string; content: string }>> {
  const results: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;

  async function walk(dirPath: string): Promise<void> {
    if (results.length >= MAX_KIRO_SPEC_FILES || totalBytes >= MAX_KIRO_SPEC_TOTAL_BYTES) return;
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${dirPath}?ref=${encodeURIComponent(headSha)}`,
      { headers },
    );
    if (!res.ok) return;
    const items = (await res.json()) as GitHubContentItem[] | GitHubContentItem;
    const list = Array.isArray(items) ? items : [items];

    for (const item of list) {
      if (results.length >= MAX_KIRO_SPEC_FILES || totalBytes >= MAX_KIRO_SPEC_TOTAL_BYTES) break;
      if (item.type === 'dir') {
        await walk(item.path);
      } else if (
        item.type === 'file' &&
        /\.(md|yaml|yml|json)$/i.test(item.path) &&
        (item.size ?? 0) <= MAX_KIRO_SPEC_TOTAL_BYTES
      ) {
        const fetched = await fetchRawFile(owner, repo, headSha, item.path, headers);
        if (fetched.ok && !fetched.isBinary) {
          const content = fetched.content;
          const bytes = new TextEncoder().encode(content).byteLength;
          if (totalBytes + bytes <= MAX_KIRO_SPEC_TOTAL_BYTES) {
            totalBytes += bytes;
            results.push({ path: item.path, content });
          }
        }
      }
    }
  }

  try {
    await walk('.kiro/specs');
  } catch {
    return [];
  }
  return results;
}

export async function onRequestGet(context: CfContext): Promise<Response> {
  const urlObj = new URL(context.request.url);
  const rawPrUrl = urlObj.searchParams.get('url')?.trim() ?? '';
  const parsed = parsePrUrl(rawPrUrl);

  if (!parsed) {
    return jsonResponse(
      {
        error: 'INVALID_PR_URL',
        message: 'Expected a public GitHub PR URL: https://github.com/<owner>/<repo>/pull/<number>',
        fallbackRecommended: true,
      },
      400,
    );
  }

  const clientIp =
    context.request.headers.get('CF-Connecting-IP') ??
    context.request.headers.get('X-Forwarded-For') ??
    'anonymous';
  if (!checkRateLimit(clientIp)) {
    return jsonResponse(
      {
        error: 'GITHUB_RATE_LIMITED',
        message: 'Per-IP request limit reached (20 requests / 10 minutes).',
        retryAfterSec: 60,
        fallbackRecommended: true,
      },
      503,
      { 'Retry-After': '60' },
    );
  }

  const { owner, repo, prNumber } = parsed;
  const serverToken = context.env?.GITHUB_READONLY_TOKEN?.trim() || undefined;
  const userHeaderToken = context.request.headers.get('X-GitHub-Token')?.trim() || undefined;
  const usedUserToken = Boolean(!serverToken && userHeaderToken);
  const ghHeaders = buildGithubHeaders(serverToken ?? userHeaderToken);

  let prRes: Response;
  try {
    prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, {
      headers: ghHeaders,
    });
  } catch {
    return jsonResponse(
      {
        error: 'GITHUB_RATE_LIMITED',
        message:
          'Network error reaching GitHub API from edge proxy. Import a local FluoroReport JSON (generated via node packages/cli/dist/index.js scan --json > fluororeport.json) or retry shortly.',
        retryAfterSec: 30,
        fallbackRecommended: true,
      },
      503,
      { 'Retry-After': '30' },
    );
  }

  if (prRes.status === 401) {
    return jsonResponse(
      {
        error: 'INVALID_GITHUB_TOKEN',
        message:
          'GitHub rejected the provided read-only token (HTTP 401). Verify your token or clear it to use unauthenticated access.',
        fallbackRecommended: false,
      },
      401,
    );
  }

  if (prRes.status === 403 || prRes.status === 429 || prRes.status >= 500) {
    const retryAfter = Number.parseInt(prRes.headers.get('Retry-After') ?? '60', 10) || 60;
    return jsonResponse(
      {
        error: 'GITHUB_RATE_LIMITED',
        message:
          'GitHub API is currently rate-limited or unavailable. Import a local FluoroReport JSON (generated via node packages/cli/dist/index.js scan --json > fluororeport.json) or retry after the rate-limit window.',
        retryAfterSec: retryAfter,
        fallbackRecommended: true,
      },
      503,
      { 'Retry-After': String(retryAfter) },
    );
  }

  if (!prRes.ok) {
    return jsonResponse(
      {
        error: 'PR_NOT_FOUND',
        message: `Unable to fetch public PR ${owner}/${repo}#${prNumber} (HTTP ${prRes.status}).`,
        fallbackRecommended: true,
      },
      400,
    );
  }

  const prMeta = (await prRes.json()) as GitHubPrMeta;
  const headSha = prMeta.head?.sha ?? '';
  const baseSha = prMeta.base?.sha ?? '';

  // Check Cloudflare Edge Cache if available, keyed and validated by headSha so updated PR heads are never served stale
  const cacheStorage =
    !usedUserToken && typeof caches !== 'undefined'
      ? (caches as unknown as { default?: Cache }).default
      : undefined;
  const cacheKey = new Request(
    `https://fluorodiff-edge-cache.local/pr/${owner}/${repo}/${prNumber}/${encodeURIComponent(headSha || 'unknown')}`,
  );
  if (cacheStorage && headSha) {
    const cached = await cacheStorage.match(cacheKey);
    if (cached) {
      const cloned = (await cached.json()) as {
        pr?: { headSha?: string };
        cache?: { hit: boolean; headSha?: string; source?: string };
      };
      if (cloned && typeof cloned === 'object' && cloned.pr?.headSha === headSha) {
        if ('cache' in cloned && cloned.cache) {
          cloned.cache.hit = true;
          cloned.cache.headSha = headSha;
          cloned.cache.source = 'edge-proxy';
        }
        return jsonResponse(cloned, 200, {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
          'X-FluoroDiff-Cache': 'HIT',
        });
      }
    }
  }

  let filesRes: Response;
  try {
    filesRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100`,
      { headers: ghHeaders },
    );
  } catch {
    return jsonResponse(
      {
        error: 'GITHUB_RATE_LIMITED',
        message:
          'Network error listing changed files from GitHub API. Import a local FluoroReport JSON (generated via node packages/cli/dist/index.js scan --json > fluororeport.json) or retry shortly.',
        retryAfterSec: 30,
        fallbackRecommended: true,
      },
      503,
      { 'Retry-After': '30' },
    );
  }

  if (filesRes.status === 401) {
    return jsonResponse(
      {
        error: 'INVALID_GITHUB_TOKEN',
        message:
          'GitHub rejected the provided read-only token (HTTP 401). Verify your token or clear it to use unauthenticated access.',
        fallbackRecommended: false,
      },
      401,
    );
  }

  if (filesRes.status === 403 || filesRes.status === 429 || filesRes.status >= 500) {
    return jsonResponse(
      {
        error: 'GITHUB_RATE_LIMITED',
        message:
          'GitHub PR files endpoint rate-limited. Import a local FluoroReport JSON (generated via node packages/cli/dist/index.js scan --json > fluororeport.json) or retry after the rate-limit window.',
        retryAfterSec: 60,
        fallbackRecommended: true,
      },
      503,
    );
  }

  if (!filesRes.ok) {
    return jsonResponse(
      {
        error: 'PR_FILES_ERROR',
        message: `Failed to list changed files for ${owner}/${repo}#${prNumber}.`,
        fallbackRecommended: true,
      },
      503,
    );
  }

  const allPrFiles = (await filesRes.json()) as GitHubPrFile[];
  const matchingFiles = allPrFiles
    .filter((f) => TS_JS_EXT_RE.test(f.filename) && f.status !== 'removed')
    .sort((a, b) => a.filename.localeCompare(b.filename));

  const truncated = matchingFiles.length > MAX_FILES;
  const selectedFiles = matchingFiles.slice(0, MAX_FILES);

  const skippedFiles: Array<{
    path: string;
    reason: SkippedFileReason;
  }> = [];

  if (truncated) {
    for (const extra of matchingFiles.slice(MAX_FILES)) {
      skippedFiles.push({ path: extra.filename, reason: 'cap_reached' });
    }
  }

  const encoder = new TextEncoder();
  let totalPayloadBytes = 0;
  const bundleFiles: Array<{
    path: string;
    status: 'added' | 'modified' | 'removed' | 'renamed';
    patch: string;
    headContent: string;
    byteLength: number;
  }> = [];

  for (const file of selectedFiles) {
    const fetched = await fetchRawFile(owner, repo, headSha, file.filename, ghHeaders);
    if (!fetched.ok) {
      skippedFiles.push({ path: file.filename, reason: 'fetch_failed' });
      continue;
    }

    if (fetched.isBinary) {
      skippedFiles.push({ path: file.filename, reason: 'binary' });
      continue;
    }

    const content = fetched.content;

    const byteLength = encoder.encode(content).byteLength;
    if (byteLength > MAX_SINGLE_FILE_BYTES) {
      skippedFiles.push({ path: file.filename, reason: 'oversized' });
      continue;
    }

    if (isMinified(content)) {
      skippedFiles.push({ path: file.filename, reason: 'minified' });
      continue;
    }

    const patch = file.patch ?? '';
    const entryBytes = byteLength + encoder.encode(patch).byteLength;
    if (totalPayloadBytes + entryBytes > MAX_TOTAL_PAYLOAD_BYTES) {
      skippedFiles.push({ path: file.filename, reason: 'cap_reached' });
      continue;
    }

    totalPayloadBytes += entryBytes;
    bundleFiles.push({
      path: file.filename,
      status: normalizeStatus(file.status),
      patch,
      headContent: content,
      byteLength,
    });
  }

  const kiroSpecs = headSha ? await probeKiroSpecs(owner, repo, headSha, ghHeaders) : [];

  const payload = {
    pr: {
      owner,
      repo,
      number: prNumber,
      title: prMeta.title ?? `PR #${prNumber}`,
      url: prMeta.html_url ?? rawPrUrl,
      baseSha,
      headSha,
      author: prMeta.user?.login ?? 'unknown',
    },
    files: bundleFiles,
    kiroSpecs,
    limits: {
      maxFiles: MAX_FILES as 25,
      truncated,
      totalMatchingFiles: matchingFiles.length,
      skippedFiles,
    },
    cache: {
      hit: false,
      fetchedAt: new Date().toISOString(),
      headSha,
      source: 'edge-proxy' as const,
    },
  };

  const response = jsonResponse(payload, 200, {
    'Cache-Control': usedUserToken
      ? 'private, no-store'
      : 'public, s-maxage=300, stale-while-revalidate=3600',
    'X-FluoroDiff-Cache': 'MISS',
  });

  if (cacheStorage && headSha) {
    const putPromise = cacheStorage.put(cacheKey, response.clone());
    if (context.waitUntil) {
      context.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return response;
}
