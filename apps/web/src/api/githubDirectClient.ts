import type { GitHubPrProxyResponse } from '../worker/protocol';
import { reconstructBeforeContent } from '../state/workbenchStore';

const MAX_FILES = 25;
const MAX_SINGLE_FILE_BYTES = 250 * 1024;
const MAX_TOTAL_PAYLOAD_BYTES = 2_500_000;
const MAX_AVG_LINE_LENGTH = 300;
const MAX_KIRO_SPEC_FILES = 10;
const MAX_KIRO_SPEC_TOTAL_BYTES = 100 * 1024;
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_SCHEMA_VERSION = 2;
const CACHE_KEY_PREFIX = 'fluorodiff:pr:';

const TS_JS_EXT_RE = /\.(ts|tsx|js|jsx|mts|cts)$/i;
const PR_URL_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:\/.*)?$/;

export type GitHubDirectErrorCode =
  | 'INVALID_PR_URL'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED_TOKEN'
  | 'PR_NOT_FOUND'
  | 'FILES_FETCH_ERROR'
  | 'GITHUB_UNAVAILABLE'
  | 'NETWORK_ERROR';

export class GitHubDirectClientError extends Error {
  public readonly code: GitHubDirectErrorCode;
  public readonly status?: number;
  public readonly rateLimited: boolean;
  public readonly retryAfterSec?: number;

  constructor(
    code: GitHubDirectErrorCode,
    message: string,
    options?: { status?: number; rateLimited?: boolean; retryAfterSec?: number },
  ) {
    super(message);
    this.name = 'GitHubDirectClientError';
    this.code = code;
    this.status = options?.status;
    this.rateLimited = options?.rateLimited ?? false;
    this.retryAfterSec = options?.retryAfterSec;
  }
}

export function isGitHubDirectClientError(err: unknown): err is GitHubDirectClientError {
  return err instanceof GitHubDirectClientError;
}

export interface ParsedDirectPrUrl {
  owner: string;
  repo: string;
  prNumber: number;
}

export function parseDirectPrUrl(rawUrl: string): ParsedDirectPrUrl | null {
  const match = rawUrl.trim().match(PR_URL_RE);
  if (!match) return null;
  const owner = match[1]!;
  const repo = match[2]!;
  const prNumber = Number.parseInt(match[3]!, 10);
  if (!Number.isFinite(prNumber) || prNumber <= 0) return null;
  return { owner, repo, prNumber };
}

export interface DirectPrCacheEntry {
  version: typeof CACHE_SCHEMA_VERSION;
  savedAt: number;
  headSha: string;
  baseSha: string;
  pr: {
    owner: string;
    repo: string;
    number: number;
  };
  payload: GitHubPrProxyResponse;
}

export interface DirectFetchOptions {
  bypassCache?: boolean;
  signal?: AbortSignal;
}

export function getDirectPrCacheKey(owner: string, repo: string, prNumber: number): string {
  return `${CACHE_KEY_PREFIX}${owner}/${repo}#${prNumber}`;
}

export function clearDirectPrCache(rawUrl?: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (rawUrl) {
      const parsed = parseDirectPrUrl(rawUrl);
      if (parsed) {
        sessionStorage.removeItem(getDirectPrCacheKey(parsed.owner, parsed.repo, parsed.prNumber));
      }
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(CACHE_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors (e.g., restricted sandbox / private browsing)
  }
}

interface GitHubPrMeta {
  title?: string;
  html_url?: string;
  user?: { login?: string };
  base?: { sha?: string };
  head?: { sha?: string };
}

interface GitHubPrFile {
  filename: string;
  previous_filename?: string;
  status: string;
  patch?: string;
}

interface GitHubContentItem {
  type: 'file' | 'dir';
  path: string;
  size?: number;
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

function encodeRepoPath(filePath: string): string {
  return filePath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

function buildGithubApiHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function parseRetryAfterSec(res: Response): number {
  const retryAfterHeader = res.headers?.get?.('Retry-After');
  if (retryAfterHeader) {
    const parsed = Number.parseInt(retryAfterHeader, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const resetHeader = res.headers?.get?.('X-RateLimit-Reset');
  if (resetHeader) {
    const resetEpochSec = Number.parseInt(resetHeader, 10);
    if (Number.isFinite(resetEpochSec) && resetEpochSec > 0) {
      const delta = resetEpochSec - Math.floor(Date.now() / 1000);
      if (delta > 0) return delta;
    }
  }
  return 60;
}

function buildRateLimitMessage(hasToken: boolean, retryAfterSec: number): string {
  const waitHint = retryAfterSec >= 120 ? `~${Math.ceil(retryAfterSec / 60)} min` : `${retryAfterSec}s`;
  if (hasToken) {
    return `GitHub API rate limit reached with the supplied token (retry in ${waitHint}). Import a local FluoroReport.json (via CLI \`scan --json\`) or retry shortly.`;
  }
  return `GitHub public API rate limit reached (60 req/hr unauthenticated; retry in ${waitHint}). Supply an optional in-memory read-only GitHub PAT (5,000 req/hr) or import a local FluoroReport.json (via CLI \`scan --json\`).`;
}

function isBinaryBytes(bytes: Uint8Array, contentType?: string | null): boolean {
  if (contentType && /^application\/octet-stream\b/i.test(contentType.trim())) {
    return true;
  }
  const sampleLen = Math.min(bytes.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0) {
      return true;
    }
  }
  return false;
}

async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new GitHubDirectClientError('NETWORK_ERROR', 'GitHub PR request was cancelled.', {
        rateLimited: false,
      });
    }
    throw new GitHubDirectClientError(
      'NETWORK_ERROR',
      'Network error contacting GitHub API. Check your internet connection or import a local FluoroReport.json.',
      { rateLimited: true },
    );
  }
}

async function fetchRawFromGithubCdn(
  owner: string,
  repo: string,
  sha: string,
  filePath: string,
  signal?: AbortSignal,
): Promise<{ ok: true; text: string; binary: boolean } | { ok: false }> {
  // Never attach Authorization to raw.githubusercontent.com (triggers CDN CORS preflight failure);
  // raw CDN downloads are unauthenticated and do not consume the 60 req/hr REST API quota.
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(sha)}/${encodeRepoPath(filePath)}`;
  try {
    const res = await fetch(url, signal ? { signal } : undefined);
    if (!res.ok) return { ok: false };
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const contentType = res.headers?.get?.('content-type') ?? null;
    if (isBinaryBytes(bytes, contentType)) {
      return { ok: true, text: '', binary: true };
    }
    return { ok: true, text: new TextDecoder().decode(bytes), binary: false };
  } catch {
    return { ok: false };
  }
}

async function fetchRawFromGithubApi(
  owner: string,
  repo: string,
  sha: string,
  filePath: string,
  token: string,
  signal?: AbortSignal,
): Promise<{ ok: true; text: string; binary: boolean } | { ok: false }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(filePath)}?ref=${encodeURIComponent(sha)}`;
  try {
    const res = await fetch(url, {
      headers: {
        ...buildGithubApiHeaders(token),
        Accept: 'application/vnd.github.raw+json',
      },
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) return { ok: false };
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const contentType = res.headers?.get?.('content-type') ?? null;
    if (isBinaryBytes(bytes, contentType)) {
      return { ok: true, text: '', binary: true };
    }
    return { ok: true, text: new TextDecoder().decode(bytes), binary: false };
  } catch {
    return { ok: false };
  }
}

async function fetchFileAtSha(
  owner: string,
  repo: string,
  sha: string,
  filePath: string,
  token?: string,
  signal?: AbortSignal,
): Promise<{ ok: true; text: string; binary: boolean } | { ok: false }> {
  if (!sha) return { ok: false };
  const cdnResult = await fetchRawFromGithubCdn(owner, repo, sha, filePath, signal);
  if (cdnResult.ok) return cdnResult;
  if (token) {
    return fetchRawFromGithubApi(owner, repo, sha, filePath, token, signal);
  }
  return { ok: false };
}

async function probeKiroSpecsDirect(
  owner: string,
  repo: string,
  headSha: string,
  apiHeaders: Record<string, string>,
  token?: string,
  signal?: AbortSignal,
): Promise<Array<{ path: string; content: string }>> {
  const results: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;
  const encoder = new TextEncoder();

  async function walk(dirPath: string): Promise<void> {
    if (results.length >= MAX_KIRO_SPEC_FILES || totalBytes >= MAX_KIRO_SPEC_TOTAL_BYTES) return;
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(dirPath)}?ref=${encodeURIComponent(headSha)}`,
      {
        headers: apiHeaders,
        ...(signal ? { signal } : {}),
      },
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
        const raw = await fetchFileAtSha(owner, repo, headSha, item.path, token, signal);
        if (raw.ok && !raw.binary) {
          const byteLength = encoder.encode(raw.text).byteLength;
          if (totalBytes + byteLength <= MAX_KIRO_SPEC_TOTAL_BYTES) {
            totalBytes += byteLength;
            results.push({ path: item.path, content: raw.text });
          }
        }
      }
    }
  }

  try {
    await walk('.kiro/specs');
  } catch {
    return results;
  }
  return results;
}

function readCachedPr(cacheKey: string): GitHubPrProxyResponse | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const rawCached = sessionStorage.getItem(cacheKey);
    if (!rawCached) return null;
    const parsed = JSON.parse(rawCached) as Partial<DirectPrCacheEntry>;
    const valid =
      parsed &&
      parsed.version === CACHE_SCHEMA_VERSION &&
      typeof parsed.savedAt === 'number' &&
      Date.now() - parsed.savedAt < CLIENT_CACHE_TTL_MS &&
      typeof parsed.headSha === 'string' &&
      parsed.headSha.length > 0 &&
      parsed.payload &&
      parsed.payload.pr?.headSha === parsed.headSha &&
      Array.isArray(parsed.payload.files);

    if (!valid || !parsed.payload) {
      sessionStorage.removeItem(cacheKey);
      return null;
    }

    return {
      ...parsed.payload,
      cache: {
        ...parsed.payload.cache,
        hit: true,
        headSha: parsed.headSha,
        source: 'github-direct',
      },
    };
  } catch {
    try {
      sessionStorage.removeItem(cacheKey);
    } catch {
      // Ignore storage cleanup errors
    }
    return null;
  }
}

function writeCachedPr(cacheKey: string, payload: GitHubPrProxyResponse): void {
  if (typeof sessionStorage === 'undefined' || !payload.pr.headSha) return;
  try {
    const entry: DirectPrCacheEntry = {
      version: CACHE_SCHEMA_VERSION,
      savedAt: Date.now(),
      headSha: payload.pr.headSha,
      baseSha: payload.pr.baseSha,
      pr: {
        owner: payload.pr.owner,
        repo: payload.pr.repo,
        number: payload.pr.number,
      },
      payload,
    };
    sessionStorage.setItem(cacheKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function handleGithubApiStatusError(
  res: Response,
  context: { owner: string; repo: string; prNumber: number; endpoint: 'pr' | 'files'; hasToken: boolean },
): never {
  if (res.status === 401) {
    throw new GitHubDirectClientError(
      'UNAUTHORIZED_TOKEN',
      'Provided GitHub token was rejected (HTTP 401). Verify your read-only PAT or clear it to use unauthenticated access.',
      { status: 401, rateLimited: false },
    );
  }
  if (res.status === 403 || res.status === 429) {
    const retryAfterSec = parseRetryAfterSec(res);
    throw new GitHubDirectClientError(
      'RATE_LIMITED',
      buildRateLimitMessage(context.hasToken, retryAfterSec),
      { status: res.status, rateLimited: true, retryAfterSec },
    );
  }
  if (res.status === 404 && context.endpoint === 'pr') {
    throw new GitHubDirectClientError(
      'PR_NOT_FOUND',
      `Public PR ${context.owner}/${context.repo}#${context.prNumber} not found (HTTP 404). Verify the repository is public and the PR number exists.`,
      { status: 404, rateLimited: false },
    );
  }
  if (res.status >= 500) {
    throw new GitHubDirectClientError(
      'GITHUB_UNAVAILABLE',
      `GitHub API is temporarily unavailable (HTTP ${res.status}). Retry shortly or import a local FluoroReport.json.`,
      { status: res.status, rateLimited: true },
    );
  }
  if (context.endpoint === 'files') {
    throw new GitHubDirectClientError(
      'FILES_FETCH_ERROR',
      `Failed to fetch changed files for ${context.owner}/${context.repo}#${context.prNumber} (HTTP ${res.status}).`,
      { status: res.status, rateLimited: false },
    );
  }
  throw new GitHubDirectClientError(
    'PR_NOT_FOUND',
    `Unable to fetch public PR ${context.owner}/${context.repo}#${context.prNumber} (HTTP ${res.status}).`,
    { status: res.status, rateLimited: false },
  );
}

/**
 * Fetches a public GitHub PR directly from api.github.com + raw.githubusercontent.com.
 * Supports an optional strictly in-memory read-only GitHub PAT (never persisted to storage),
 * fetches exact `baseContent` (with clean patch-based reconstruction fallback) for Live TS AST Repair,
 * and caches payloads in `sessionStorage` keyed with `headSha` metadata.
 */
export async function fetchPublicPrDirectlyFromGitHub(
  rawUrl: string,
  optionalToken?: string,
  options?: DirectFetchOptions,
): Promise<GitHubPrProxyResponse> {
  const parsed = parseDirectPrUrl(rawUrl);
  if (!parsed) {
    throw new GitHubDirectClientError(
      'INVALID_PR_URL',
      'Expected a public GitHub PR URL: https://github.com/<owner>/<repo>/pull/<number>',
      { rateLimited: false },
    );
  }

  const { owner, repo, prNumber } = parsed;
  const cleanToken = optionalToken?.trim() || undefined;
  const cacheKey = getDirectPrCacheKey(owner, repo, prNumber);

  if (!options?.bypassCache) {
    const cached = readCachedPr(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const headers = buildGithubApiHeaders(cleanToken);
  const fetchInit: RequestInit = {
    headers,
    ...(options?.signal ? { signal: options.signal } : {}),
  };

  const prRes = await safeFetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}`,
    fetchInit,
  );

  if (!prRes.ok) {
    handleGithubApiStatusError(prRes, {
      owner,
      repo,
      prNumber,
      endpoint: 'pr',
      hasToken: Boolean(cleanToken),
    });
  }

  let prMeta: GitHubPrMeta;
  try {
    prMeta = (await prRes.json()) as GitHubPrMeta;
  } catch {
    throw new GitHubDirectClientError(
      'GITHUB_UNAVAILABLE',
      `Received malformed JSON metadata for ${owner}/${repo}#${prNumber}.`,
      { status: prRes.status, rateLimited: true },
    );
  }

  const headSha = prMeta.head?.sha ?? '';
  const baseSha = prMeta.base?.sha ?? '';

  const filesRes = await safeFetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=100`,
    fetchInit,
  );

  if (!filesRes.ok) {
    handleGithubApiStatusError(filesRes, {
      owner,
      repo,
      prNumber,
      endpoint: 'files',
      hasToken: Boolean(cleanToken),
    });
  }

  let allPrFiles: GitHubPrFile[];
  try {
    const parsedFiles = (await filesRes.json()) as unknown;
    if (!Array.isArray(parsedFiles)) {
      throw new Error('Expected array of PR files');
    }
    allPrFiles = parsedFiles as GitHubPrFile[];
  } catch {
    throw new GitHubDirectClientError(
      'FILES_FETCH_ERROR',
      `Received malformed changed-files list for ${owner}/${repo}#${prNumber}.`,
      { status: filesRes.status, rateLimited: false },
    );
  }

  const matchingFiles = allPrFiles
    .filter((f) => TS_JS_EXT_RE.test(f.filename) && f.status !== 'removed')
    .sort((a, b) => a.filename.localeCompare(b.filename));

  const truncated = matchingFiles.length > MAX_FILES;
  const selectedFiles = matchingFiles.slice(0, MAX_FILES);
  const skippedFiles: GitHubPrProxyResponse['limits']['skippedFiles'] = truncated
    ? matchingFiles.slice(MAX_FILES).map((f) => ({ path: f.filename, reason: 'cap_reached' as const }))
    : [];

  const encoder = new TextEncoder();
  let totalPayloadBytes = 0;
  const bundleFiles: GitHubPrProxyResponse['files'] = [];

  for (const file of selectedFiles) {
    const raw = await fetchFileAtSha(owner, repo, headSha, file.filename, cleanToken, options?.signal);
    if (!raw.ok) {
      skippedFiles.push({ path: file.filename, reason: 'fetch_failed' });
      continue;
    }
    if (raw.binary) {
      skippedFiles.push({ path: file.filename, reason: 'binary' });
      continue;
    }

    const byteLength = encoder.encode(raw.text).byteLength;
    if (byteLength > MAX_SINGLE_FILE_BYTES) {
      skippedFiles.push({ path: file.filename, reason: 'oversized' });
      continue;
    }
    if (isMinified(raw.text)) {
      skippedFiles.push({ path: file.filename, reason: 'minified' });
      continue;
    }

    const normalizedStatus = normalizeStatus(file.status);
    const patch = file.patch ?? '';
    const entryBytes = byteLength + encoder.encode(patch).byteLength;
    if (totalPayloadBytes + entryBytes > MAX_TOTAL_PAYLOAD_BYTES) {
      skippedFiles.push({ path: file.filename, reason: 'cap_reached' });
      continue;
    }

    let baseContent: string;
    if (normalizedStatus === 'added') {
      baseContent = '';
    } else if (baseSha) {
      const basePath =
        normalizedStatus === 'renamed' && file.previous_filename
          ? file.previous_filename
          : file.filename;
      const baseRaw = await fetchFileAtSha(owner, repo, baseSha, basePath, cleanToken, options?.signal);
      if (
        baseRaw.ok &&
        !baseRaw.binary &&
        encoder.encode(baseRaw.text).byteLength <= MAX_SINGLE_FILE_BYTES
      ) {
        baseContent = baseRaw.text;
      } else {
        baseContent = reconstructBeforeContent(raw.text, patch, normalizedStatus);
      }
    } else {
      baseContent = reconstructBeforeContent(raw.text, patch, normalizedStatus);
    }

    totalPayloadBytes += entryBytes;
    bundleFiles.push({
      path: file.filename,
      status: normalizedStatus,
      patch,
      headContent: raw.text,
      baseContent,
      byteLength,
    });
  }

  const kiroSpecs = headSha
    ? await probeKiroSpecsDirect(owner, repo, headSha, headers, cleanToken, options?.signal)
    : [];

  const payload: GitHubPrProxyResponse = {
    pr: {
      owner,
      repo,
      number: prNumber,
      title: prMeta.title ?? `PR #${prNumber}`,
      url: prMeta.html_url ?? rawUrl.trim(),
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
      source: 'github-direct',
    },
  };

  writeCachedPr(cacheKey, payload);
  return payload;
}

function isStaticGithubPagesHost(): boolean {
  if (typeof window === 'undefined' || !window.location?.hostname) return false;
  return window.location.hostname.toLowerCase().endsWith('.github.io');
}

/**
 * Environment-aware PR loader for GitHub Pages, local Vite, Cloudflare Pages, and Vercel:
 * - On *.github.io static hosts, goes directly to GitHub API (no noisy 404 probe to /api/github/pr).
 * - On proxy-capable hosts (local Vite, Cloudflare Pages, Vercel), tries `/api/github/pr` first
 *   (forwarding optional in-memory PAT via `X-GitHub-Token` header) and automatically falls back
 *   to `fetchPublicPrDirectlyFromGitHub` if `/api/github/pr` is absent or returns non-JSON.
 */
export async function fetchPublicPrAuto(
  rawUrl: string,
  optionalToken?: string,
  options?: DirectFetchOptions,
): Promise<GitHubPrProxyResponse> {
  const trimmedUrl = rawUrl.trim();
  const cleanToken = optionalToken?.trim() || undefined;

  if (!parseDirectPrUrl(trimmedUrl)) {
    throw new GitHubDirectClientError(
      'INVALID_PR_URL',
      'Expected a public GitHub PR URL: https://github.com/<owner>/<repo>/pull/<number>',
      { rateLimited: false },
    );
  }

  if (isStaticGithubPagesHost()) {
    return fetchPublicPrDirectlyFromGitHub(trimmedUrl, cleanToken, options);
  }

  const proxyHeaders: Record<string, string> = {};
  if (cleanToken) {
    proxyHeaders['X-GitHub-Token'] = cleanToken;
  }

  const proxyRes = await fetch(`/api/github/pr?url=${encodeURIComponent(trimmedUrl)}`, {
    headers: proxyHeaders,
    ...(options?.signal ? { signal: options.signal } : {}),
  }).catch(() => null);

  const contentType = proxyRes?.headers?.get?.('content-type') ?? '';
  if (proxyRes && contentType.includes('application/json')) {
    const json = (await proxyRes.json()) as GitHubPrProxyResponse & {
      error?: string;
      message?: string;
      retryAfterSec?: number;
      fallbackRecommended?: boolean;
    };
    if (!proxyRes.ok) {
      const code: GitHubDirectErrorCode =
        proxyRes.status === 401
          ? 'UNAUTHORIZED_TOKEN'
          : proxyRes.status === 503 || json.error === 'GITHUB_RATE_LIMITED'
            ? 'RATE_LIMITED'
            : json.error === 'INVALID_PR_URL'
              ? 'INVALID_PR_URL'
              : 'PR_NOT_FOUND';
      throw new GitHubDirectClientError(
        code,
        json.message ?? `GitHub proxy returned HTTP ${proxyRes.status}`,
        {
          status: proxyRes.status,
          rateLimited: proxyRes.status === 503 || Boolean(json.fallbackRecommended),
          retryAfterSec: json.retryAfterSec,
        },
      );
    }
    return json;
  }

  return fetchPublicPrDirectlyFromGitHub(trimmedUrl, cleanToken, options);
}
