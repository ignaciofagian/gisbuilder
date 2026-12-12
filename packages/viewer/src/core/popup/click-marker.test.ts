import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const added: HTMLElement[] = [];

vi.mock('maplibre-gl', () => ({
  Marker: class {
    private readonly element: HTMLElement;
    constructor({ element }: { element: HTMLElement }) {
      this.element = element;
    }
    setLngLat() {
      return this;
    }
    addTo() {
      added.push(this.element);
      document.body.appendChild(this.element);
      return this;
    }
    remove() {
      this.element.remove();
      return this;
    }
  },
}));

const { ClickMarker, LOADING_DELAY_MS } = await import('./click-marker');

const map = {} as never;
const marker = (): HTMLElement | null => document.querySelector('.gb-click-marker');

describe('ClickMarker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    added.length = 0;
  });

  it('shows the loading state only when the answer is slow', () => {
    const clicks = new ClickMarker(map, 'Loading');
    clicks.loading([0, 0]);
    vi.advanceTimersByTime(LOADING_DELAY_MS - 1);
    expect(marker()).toBeNull();

    vi.advanceTimersByTime(1);
    expect(marker()?.dataset.state).toBe('loading');
    expect(marker()?.getAttribute('role')).toBe('status');
    expect(marker()?.getAttribute('aria-label')).toBe('Loading');
  });

  it('never flashes the spinner when the answer comes at once', () => {
    const clicks = new ClickMarker(map, 'Loading');
    clicks.loading([0, 0]);
    clicks.select([0, 0]);
    vi.advanceTimersByTime(LOADING_DELAY_MS * 2);
    expect(added.map((element) => element.dataset.state)).toEqual(['selected']);
    expect(marker()?.getAttribute('aria-hidden')).toBe('true');
    expect(marker()?.hasAttribute('role')).toBe(false);
  });

  it('removes the marker and any pending loading state on clear', () => {
    const clicks = new ClickMarker(map, 'Loading');
    clicks.select([0, 0]);
    clicks.clear();
    expect(marker()).toBeNull();

    clicks.loading([0, 0]);
    clicks.clear();
    vi.advanceTimersByTime(LOADING_DELAY_MS * 2);
    expect(marker()).toBeNull();
  });
});
