/**
 * Pure placement math for floating panels: which slot each open panel takes,
 * and where a slot lands when panels cascade (Dart) or tile (Launchpad).
 */

export interface PanelSize {
  width: number;
  height: number;
}

export interface PanelPoint {
  left: number;
  top: number;
}

/**
 * Gives every open panel a placement slot. A panel keeps its slot while it
 * stays open (bringing it to the front does not move it); a newly opened
 * panel takes the lowest free slot, so closing a panel frees its place for
 * the next one. Returns `previous` itself when nothing changed.
 */
export function assignPanelSlots(
  previous: ReadonlyMap<string, number>,
  openIds: readonly string[],
): ReadonlyMap<string, number> {
  const next = new Map<string, number>();
  for (const id of openIds) {
    const slot = previous.get(id);
    if (slot !== undefined) next.set(id, slot);
  }
  const used = new Set(next.values());
  for (const id of openIds) {
    if (next.has(id)) continue;
    let slot = 0;
    while (used.has(slot)) slot += 1;
    used.add(slot);
    next.set(id, slot);
  }
  const unchanged = next.size === previous.size && [...next].every(([id, slot]) => previous.get(id) === slot);
  return unchanged ? previous : next;
}

/** Offset, in pixels, between two cascading panels (WAB Dart). */
export const CASCADE_STEP = 10;
/** Cascade length: after this many panels the cascade starts over. */
export const CASCADE_LENGTH = 10;

/** Offset (same on both axes) of the panel in `slot` in a cascade. */
export function cascadeOffset(slot: number, step = CASCADE_STEP, length = CASCADE_LENGTH): number {
  return (Math.max(0, slot) % length) * step;
}

/** Largest offset of a cascade (its last panel), to keep room for the whole cascade. */
export const MAX_CASCADE_OFFSET = cascadeOffset(CASCADE_LENGTH - 1);

export interface TileOptions {
  /** Size of the area hosting the panels (0 when not measured yet). */
  area: PanelSize;
  /** Size of one panel. */
  size: PanelSize;
  /** Position of the first tile. */
  origin: PanelPoint;
  /** Space between tiles. */
  gap: number;
  /** Space kept free at the bottom of the area (e.g. a launcher bar). Defaults to `origin.left`. */
  bottom?: number;
}

/**
 * Position of the panel in `slot` when panels are tiled left to right,
 * wrapping into rows (WAB Launchpad). When the area is full, tiling starts
 * over from the origin, shifted by one cascade step per full page so panels
 * never cover each other exactly. The right margin mirrors `origin.left`.
 */
export function tilePosition(
  slot: number,
  { area, size, origin, gap, bottom = origin.left }: TileOptions,
): PanelPoint {
  const fit = (available: number, length: number): number =>
    Math.max(1, Math.floor((available + gap) / (length + gap)));
  const columns = fit(area.width - 2 * origin.left, size.width);
  const rows = fit(area.height - origin.top - bottom, size.height);
  const index = Math.max(0, slot);
  const perPage = columns * rows;
  const page = Math.floor(index / perPage);
  const inPage = index % perPage;
  const shift = cascadeOffset(page);
  return {
    left: origin.left + (inPage % columns) * (size.width + gap) + shift,
    top: origin.top + Math.floor(inPage / columns) * (size.height + gap) + shift,
  };
}

/** Clamps `value` to `[min, max]`; when `max < min` the maximum wins (the area is too small). */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, Math.min(min, max)), max);
}

/** Keeps a resized panel between its minimum size and the room left in its area. */
export function clampPanelSize(size: PanelSize, min: PanelSize, max: PanelSize): PanelSize {
  return {
    width: Math.round(clamp(size.width, min.width, max.width)),
    height: Math.round(clamp(size.height, min.height, max.height)),
  };
}
