/**
 * Resolves a public asset path against Vite's BASE_URL so that assets
 * load correctly regardless of whether the app is served from the root domain
 * (e.g. dev server, custom domain) or a GitHub Pages repository subfolder
 * (e.g. https://<username>.github.io/<repo>/).
 */
export function resolveAssetUrl(urlPath: string): string {
  if (!urlPath) return urlPath;
  if (/^https?:\/\//i.test(urlPath) || urlPath.startsWith('blob:') || urlPath.startsWith('data:')) {
    return urlPath;
  }
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = urlPath.startsWith('/') ? urlPath.slice(1) : urlPath;
  return `${cleanBase}${cleanPath}`;
}
