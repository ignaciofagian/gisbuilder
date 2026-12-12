/**
 * Resolves a possibly relative URL template against a base URL, keeping
 * `{placeholder}` tokens intact (the URL parser percent-encodes braces).
 */
export function resolveTemplateUrl(url: string, base: string): string {
  return new URL(url, base).href.replace(/%7B/gi, '{').replace(/%7D/gi, '}');
}

/** Appends query parameters to a URL, skipping undefined values. */
export function withQuery(
  url: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const target = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) target.searchParams.set(key, String(value));
  }
  return target.href;
}

/** Removes trailing slashes so path segments can be appended safely. */
export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
