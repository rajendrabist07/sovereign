export const DEFAULT_SITE_URL = "https://sovereign-saas-platform.vercel.app";

type Env = Record<string, string | undefined>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function getSiteUrl(env: Env = process.env): string {
  const raw = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return DEFAULT_SITE_URL;
  }

  if (url.username !== "" || url.password !== "") return DEFAULT_SITE_URL;

  const isHttps = url.protocol === "https:";
  const isLocalHttp = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (!isHttps && !isLocalHttp) return DEFAULT_SITE_URL;

  return url.origin;
}

export function absoluteUrl(path: string, env: Env = process.env): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return getSiteUrl(env) + clean;
}
