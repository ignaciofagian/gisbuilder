/** Tailwind's `sm` breakpoint: below it, the viewer switches to its narrow (mobile) presentation. */
export const NARROW_QUERY = '(max-width: 639px)';

/** Whether the screen is narrow right now, for decisions taken once (e.g. an initial state). */
export function isNarrowScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.(NARROW_QUERY).matches === true;
}
