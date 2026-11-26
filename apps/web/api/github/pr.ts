import { onRequestGet } from '../../functions/api/github/pr';

export const config = { runtime: 'edge' };

export default function handler(request: Request): Promise<Response> {
  return onRequestGet({
    request,
    env: {
      GITHUB_READONLY_TOKEN: process.env.GITHUB_READONLY_TOKEN,
      CF_PAGES_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA ?? 'vercel-edge',
    },
  });
}
