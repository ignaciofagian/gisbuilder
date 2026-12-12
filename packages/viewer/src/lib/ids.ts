/**
 * Turns any text into a valid layer id and makes it unique by appending
 * `-2`, `-3`... when it clashes with `existingIds`.
 */
export function uniqueLayerId(base: string, existingIds: Iterable<string>): string {
  const taken = new Set(existingIds);
  const sanitized = base.replace(/[^A-Za-z0-9_\-.]+/g, '-').replace(/^-+|-+$/g, '') || 'layer';
  if (!taken.has(sanitized)) return sanitized;
  for (let suffix = 2; ; suffix++) {
    const candidate = `${sanitized}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
