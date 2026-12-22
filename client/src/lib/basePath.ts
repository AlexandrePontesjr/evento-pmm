const rawBaseUrl = (
  typeof import.meta.env !== "undefined" ? (import.meta.env.BASE_URL ?? "/") : "/"
).trim();

/**
 * Normalizes a base URL path without trailing slash (e.g. `""` for root or `"/sorteio-pmm"`).
 */
export function normalizeBasePath(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "/" || trimmed === "") {
    return "";
  }
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  return stripped ? `/${stripped}` : "";
}

/**
 * Normalized base path without trailing slash (e.g. `""` for root or `"/sorteio-pmm"` for subpath).
 */
export const APP_BASE_PATH = normalizeBasePath(rawBaseUrl);

/**
 * Prefixes an app-relative path (API, WS, uploads, static assets) with `APP_BASE_PATH`.
 * Leaves absolute URLs, data/blob URIs, and already-prefixed paths unchanged.
 */
export function withBase(path: string, basePath = APP_BASE_PATH): string {
  if (!path) return path;
  if (/^(https?:\/\/|data:|blob:|\/\/)/i.test(path)) {
    return path;
  }
  if (!basePath) {
    return path;
  }
  if (path === basePath || path.startsWith(`${basePath}/`)) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${basePath}${normalized}`;
}

/**
 * Joins an origin or public base URL with a route path, inserting `APP_BASE_PATH` if not already present.
 */
export function joinPublicUrl(
  originOrBase: string,
  routePath: string,
  basePath = APP_BASE_PATH
): string {
  const cleanBase = originOrBase.replace(/\/+$/, "");
  const cleanRoute = routePath.startsWith("/") ? routePath : `/${routePath}`;
  if (!basePath) {
    return `${cleanBase}${cleanRoute}`;
  }
  if (cleanBase.endsWith(basePath)) {
    return `${cleanBase}${cleanRoute}`;
  }
  return `${cleanBase}${basePath}${cleanRoute}`;
}
