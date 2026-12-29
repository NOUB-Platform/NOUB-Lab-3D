/**
 * Asset URL resolution and candidate fallback utilities for NOUB LAB 3D.
 *
 * Supports:
 * 1. Root domain / dev server deployment (e.g. /models/...)
 * 2. GitHub Pages subdirectory deployment via Vite dist (e.g. ./models/...)
 * 3. GitHub Pages direct repository branch root deployment (e.g. ./public/models/...)
 */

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

let preferPublicPrefix =
  typeof window !== 'undefined' &&
  (window.location.hostname.endsWith('github.io') || window.location.pathname.includes('/public/'));

export function setPreferPublicPrefix(val: boolean): void {
  preferPublicPrefix = val;
}

export function isPreferPublicPrefix(): boolean {
  return preferPublicPrefix;
}

/**
 * Returns candidate URLs for an asset path in prioritized order.
 * - Standard path: ./models/...
 * - Direct repository branch path: ./public/models/...
 */
export function getAssetUrlCandidates(urlPath: string): string[] {
  if (!urlPath) return [];
  if (/^https?:\/\//i.test(urlPath) || urlPath.startsWith('blob:') || urlPath.startsWith('data:')) {
    return [urlPath];
  }

  const clean = urlPath.startsWith('/') ? urlPath.slice(1) : urlPath;
  let standardPath: string;
  let publicPath: string;

  if (clean.startsWith('public/')) {
    publicPath = clean;
    standardPath = clean.slice('public/'.length);
  } else {
    standardPath = clean;
    publicPath = `public/${clean}`;
  }

  const standardUrl = resolveAssetUrl(standardPath);
  const publicUrl = resolveAssetUrl(publicPath);

  if (preferPublicPrefix) {
    return [publicUrl, standardUrl];
  }
  return [standardUrl, publicUrl];
}

/**
 * Fetches JSON with automatic candidate fallback (e.g. for catalog.json).
 * If the primary URL 404s, it immediately tries the fallback candidate.
 */
export async function fetchJsonWithAssetFallback<T = unknown>(
  urlPath: string,
  init?: RequestInit,
): Promise<T> {
  const candidates = getAssetUrlCandidates(urlPath);
  let lastErr: unknown = null;

  for (const cand of candidates) {
    try {
      const res = await fetch(cand, init);
      if (res.ok) {
        if (cand.includes('/public/') || cand.startsWith('public/')) {
          setPreferPublicPrefix(true);
        }
        return (await res.json()) as T;
      }
      lastErr = new Error(`Catalog HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error(`Failed to fetch asset: ${urlPath}`);
}

/**
 * Loads a 3D model with automatic candidate fallback.
 * Tries the candidates in order; if one fails with 404/network error,
 * automatically falls back to the next candidate URL.
 */
export async function loadGltfWithAssetFallback<T = unknown>(
  loader: {
    load: (
      url: string,
      onLoad: (data: T) => void,
      onProgress?: (event: ProgressEvent) => void,
      onError?: (err: unknown) => void,
    ) => void;
  },
  urlPath: string,
  onProgress?: (event: ProgressEvent) => void,
): Promise<T> {
  const candidates = getAssetUrlCandidates(urlPath);
  let lastErr: unknown = null;

  for (const cand of candidates) {
    try {
      const result = await new Promise<T>((resolve, reject) => {
        loader.load(
          cand,
          (gltf) => resolve(gltf),
          onProgress,
          (err) => reject(err),
        );
      });
      if (cand.includes('/public/') || cand.startsWith('public/')) {
        setPreferPublicPrefix(true);
      }
      return result;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error(`Failed to load 3D model: ${urlPath}`);
}
