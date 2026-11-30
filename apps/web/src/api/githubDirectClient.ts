import type { GitHubPrProxyResponse } from '../worker/protocol';

const MAX_FILES = 25;
const MAX_SINGLE_FILE_BYTES = 250 * 1024;
const MAX_TOTAL_PAYLOAD_BYTES = 2_500_000;
const MAX_AVG_LINE_LENGTH = 300;
const MAX_KIRO_SPEC_FILES = 10;
const MAX_KIRO_SPEC_TOTAL_BYTES = 100 * 1024;
const CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;

const TS_JS_EXT_RE = /\.(ts|tsx|js|jsx|mts|cts)$/i;
const PR_URL_RE =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)(?:\/.*)?$/;

interface GitHubPrMeta {
  title?: string;
  html_url?: string;
  user?: { login?: string };
  base?: { sha?: string };
  head?: { sha?: string };
}

interface GitHubPrFile {
  filename: string;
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

async function fetchRawFromGithubCdn(
  owner: string,
  repo: string,
  sha: string,
  filePath: string,
): Promise<{ ok: true; text: string; binary: boolean } | { ok: false }> {
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(sha)}/${encodeRepoPath(filePath)}`;
  const res = await fetch(url);
  if (!res.ok) return { ok: false };
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const sampleLen = Math.min(bytes.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0) {
      return { ok: true, text: '', binary: true };
    }
  }
  return { ok: true, text: new TextDecoder().decode(bytes), binary: false };
}

async function probeKiroSpecsDirect(
  owner: string,
  repo: string,
  headSha: string,
): Promise<Array<{ path: string; content: string }>> {
  const results: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;
  const encoder = new TextEncoder();

  async function walk(dirPath: string): Promise<void> {
    if (results.length >= MAX_KIRO_SPEC_FILES || totalBytes >= MAX_KIRO_SPEC_TOTAL_BYTES) return;
    const res = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${encodeRepoPath(dirPath)}?ref=${encodeURIComponent(headSha)}`,
      { headers: { Accept: 'application/vnd.github+json' } },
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
        const raw = await fetchRawFromGithubCdn(owner, repo, headSha, item.path);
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
    return [];
  }
  return results;
}

export async function fetchPublicPrDirectlyFromGitHub(rawUrl: string): Promise<GitHubPrProxyResponse> {
  const match = rawUrl.trim().match(PR_URL_RE);
  if (!match) {
    throw new Error('Expected a public GitHub PR URL: https://github.com/<owner>/<repo>/pull/<number>');
  }

  const owner = match[1]!;
  const repo = match[2]!;
  const prNumber = Number.parseInt(match[3]!, 10);
  const cacheKey = `fluorodiff:pr:${owner}/${repo}#${prNumber}`;

  if (typeof sessionStorage !== 'undefined') {
    try {
      const rawCached = sessionStorage.getItem(cacheKey);
      if (rawCached) {
        const parsed = JSON.parse(rawCached) as {
          savedAt: number;
          payload: GitHubPrProxyResponse;
        };
        if (Date.now() - parsed.savedAt < CLIENT_CACHE_TTL_MS) {
          return {
            ...parsed.payload,
            cache: {
              ...parsed.payload.cache,
              hit: true,
            },
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  const headers = { Accept: 'application/vnd.github+json' };
  const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, {
    headers,
  });

  if (prRes.status === 403 || prRes.status === 429) {
    throw new Error(
      'GitHub public API rate limit reached (60 req/hr). Import a local FluoroReport.json (via CLI `scan --json`) or retry shortly.',
    );
  }
  if (!prRes.ok) {
    throw new Error(`Unable to fetch public PR ${owner}/${repo}#${prNumber} (HTTP ${prRes.status}).`);
  }

  const prMeta = (await prRes.json()) as GitHubPrMeta;
  const headSha = prMeta.head?.sha ?? '';
  const baseSha = prMeta.base?.sha ?? '';

  const filesRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100`,
    { headers },
  );
  if (!filesRes.ok) {
    throw new Error(`Failed to fetch changed files for ${owner}/${repo}#${prNumber} (HTTP ${filesRes.status}).`);
  }

  const allPrFiles = (await filesRes.json()) as GitHubPrFile[];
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
    const raw = await fetchRawFromGithubCdn(owner, repo, headSha, file.filename);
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
      headContent: raw.text,
      byteLength,
    });
  }

  const kiroSpecs = headSha ? await probeKiroSpecsDirect(owner, repo, headSha) : [];

  const payload: GitHubPrProxyResponse = {
    pr: {
      owner,
      repo,
      number: prNumber,
      title: prMeta.title ?? `PR #${prNumber}`,
      url: prMeta.html_url ?? rawUrl,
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
    },
  };

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(
        cacheKey,
        JSON.stringify({ savedAt: Date.now(), payload }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  return payload;
}
