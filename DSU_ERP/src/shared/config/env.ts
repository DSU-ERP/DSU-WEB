/**
 * Plain HTTP stays inside the server: a single-label Docker service name
 * (e.g. "api") or a loopback / RFC 1918 address. Anything else needs HTTPS in
 * production.
 */
export function isInternalHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "::1") return true;
  const ip = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(host) && !/^\d+$/.test(host);
}

export function backendOrigin(value = process.env.DSU_BACKEND_URL) {
  try {
    const url = new URL(value || "");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw Error();
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:" && !isInternalHost(url.hostname)) throw Error();
    return url;
  } catch { throw Error("DSU_BACKEND_URL must be a valid backend origin using HTTPS in production (plain HTTP only for an internal service)."); }
}

export function authConfiguration() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw Error("Campus authentication is not configured.");
  return { url, key };
}
