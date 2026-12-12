import type { AuthProxy } from '@ignaciofagian/gisbuilder-config';
import { trimTrailingSlash } from '@/lib/url';

/**
 * Root of the ArcGIS site serving `url`: `https://host/arcgis` for
 * `https://host/arcgis/rest/services/...`, `https://host/portal` for
 * `https://host/portal/sharing/rest/...`. Null for non-ArcGIS URLs.
 */
export function serverRootOf(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const match = /^(.*?)\/(?:rest|sharing|tokens)(?:\/|$)/i.exec(parsed.pathname);
  return match ? `${parsed.origin}${match[1]}`.toLowerCase() : null;
}

/**
 * Case-insensitive prefix test on normalized URLs (scheme and host are case-insensitive).
 * The prefix must end at a host or path boundary: `https://host/arcgis` covers
 * `https://host/arcgis/rest/...` but not `https://host.evil.net/...` or
 * `https://host/arcgis-other/...`, so credentials never go to look-alike URLs.
 */
export function hasUrlPrefix(url: string, prefix: string): boolean {
  const normalized = trimTrailingSlash(prefix.toLowerCase());
  const target = url.toLowerCase();
  if (!target.startsWith(normalized)) return false;
  const next = target.charAt(normalized.length);
  return next === '' || next === '/' || next === '?' || next === '#';
}

/** ArcGIS Online hosts share the www.arcgis.com sign-in. */
export function isArcGisOnline(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'arcgis.com' || host.endsWith('.arcgis.com');
  } catch {
    return false;
  }
}

/** Proxy that must forward `url`, if any (resource-proxy rules: longest prefix wins). */
export function proxyFor(url: string, proxy: AuthProxy | undefined): string | undefined {
  if (!proxy || url.startsWith(proxy.url)) return undefined;
  const rule = proxy.rules
    .filter((candidate) => hasUrlPrefix(url, candidate.urlPrefix))
    .sort((a, b) => b.urlPrefix.length - a.urlPrefix.length)[0];
  if (rule) return rule.proxyUrl ?? proxy.url;
  return proxy.alwaysUseProxy ? proxy.url : undefined;
}

/** `<proxy>?<url>`, the format of Esri's resource-proxy. */
export function throughProxy(url: string, proxyUrl: string): string {
  return `${proxyUrl}?${url}`;
}

/**
 * Adds `token` to a URL without re-encoding the rest of it: MapLibre tile
 * templates contain placeholders such as `{bbox-epsg-3857}` that must stay verbatim.
 */
export function withTokenParam(url: string, token: string): string {
  const hashIndex = url.indexOf('#');
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
  const cleaned = base.replace(/([?&])token=[^&]*(&|$)/i, (_, separator: string, next: string) =>
    next ? separator : '',
  );
  const separator = cleaned.includes('?') ? (/[?&]$/.test(cleaned) ? '' : '&') : '?';
  return `${cleaned}${separator}token=${encodeURIComponent(token)}${hash}`;
}
