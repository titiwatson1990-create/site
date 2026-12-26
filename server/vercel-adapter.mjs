// Adapt the exact same server implementation used by ChatGPT Sites to Vercel.
// Worker asset bundling is deliberately not used here: Vercel serves client-dist.
import worker from '../worker/index.js';

export function runtimeEnv(env=process.env) {
  return {
    SUPABASE_URL: env.SUPABASE_URL?.trim() || '',
    SUPABASE_ANON_KEY: env.SUPABASE_ANON_KEY?.trim() || '',
    OPENAI_API_KEY: env.OPENAI_API_KEY?.trim() || '',
    OPENAI_MODEL: env.OPENAI_MODEL?.trim() || '',
  };
}

export async function serveRoute(request, pathname, env=process.env) {
  const url = new URL(request.url);
  // A platform rewrite may change the URL pathname. The route entrypoint
  // itself determines the endpoint; no user-controlled dispatch is necessary.
  url.pathname = pathname;
  return worker.fetch(new Request(url, request), runtimeEnv(env));
}
