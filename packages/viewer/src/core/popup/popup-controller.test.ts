import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';

const findFreeShift = vi.fn(() => ({ dx: 0, dy: 0 }));
/** Where the popup is on screen, over a map of 1000 x 800 pixels. */
let popupRect = new DOMRect(400, 200, 300, 200);

vi.mock('maplibre-gl', () => ({
  LngLat: { convert: (value: unknown) => value },
  Popup: class {
    private readonly element = document.createElement('div');
    private onClose = (): void => {};
    setLngLat() {
      return this;
    }
    setDOMContent(content: HTMLElement) {
      this.element.append(content);
      return this;
    }
    addTo(map: { getContainer(): HTMLElement }) {
      map.getContainer().append(this.element);
      return this;
    }
    getElement() {
      this.element.getBoundingClientRect = () => popupRect;
      return this.element;
    }
    on(_type: string, listener: () => void) {
      this.onClose = listener;
    }
    remove() {
      this.element.remove();
      this.onClose();
    }
  },
}));
vi.mock('./PopupContent', () => ({ PopupContent: () => null }));
vi.mock('./click-marker', () => ({
  CLICK_MARKER_RADIUS: 10,
  ClickMarker: class {
    loading() {}
    select() {}
    clear() {}
  },
}));
vi.mock('./popup-placement', () => ({
  POPUP_MARGIN: 8,
  sampleCoverage: () => ({ cols: 1, rows: 1, cell: 24, covered: [false] }),
  tallestFreeHeight: () => 600,
  findFreeShift,
}));

const { createViewerI18n } = await import('../i18n');
const { PopupController } = await import('./popup-controller');
const { SHOW_POPUP_EVENT } = await import('./show-popup');

/** Longer than the wait for a panel plus the next animation frame. */
const SETTLED_MS = 400;

function setup() {
  const container = document.createElement('div');
  container.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
  document.body.append(container);
  const panBy = vi.fn();
  const map = {
    on: vi.fn(),
    off: vi.fn(),
    getContainer: () => container,
    isMoving: () => false,
    panBy,
  };
  const store = createStore(() => ({ openPanelIds: [] as string[] }));
  const popups = new PopupController(
    { map, config: { layers: [] } } as never,
    createViewerI18n(),
    store as never,
  );
  const show = () =>
    container.dispatchEvent(
      new CustomEvent(SHOW_POPUP_EVENT, { detail: { lngLat: [0, 0], features: [{ layerId: 'a' }] } }),
    );
  return { popups, store, panBy, show };
}

describe('PopupController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    findFreeShift.mockReturnValue({ dx: 0, dy: 0 });
    popupRect = new DOMRect(400, 200, 300, 200);
  });

  it('moves the open popup out from under a panel opened later', () => {
    const { popups, store, panBy, show } = setup();
    show();
    vi.advanceTimersByTime(SETTLED_MS);
    expect(panBy).not.toHaveBeenCalled();

    findFreeShift.mockReturnValue({ dx: 120, dy: -30 });
    store.setState({ openPanelIds: ['charts'] });
    vi.advanceTimersByTime(SETTLED_MS);
    expect(panBy).toHaveBeenCalledExactlyOnceWith([-120, 30], expect.anything());
    popups.destroy();
  });

  it('leaves the map alone when a panel closes or no popup is open', () => {
    const { popups, store, panBy, show } = setup();
    findFreeShift.mockReturnValue({ dx: 120, dy: 0 });
    store.setState({ openPanelIds: ['charts'] });
    vi.advanceTimersByTime(SETTLED_MS);
    expect(panBy).not.toHaveBeenCalled();

    findFreeShift.mockReturnValue({ dx: 0, dy: 0 });
    show();
    vi.advanceTimersByTime(SETTLED_MS);
    findFreeShift.mockReturnValue({ dx: 120, dy: 0 });
    store.setState({ openPanelIds: [] });
    vi.advanceTimersByTime(SETTLED_MS);
    expect(panBy).not.toHaveBeenCalled();
    popups.destroy();
  });

  it('does not bring back a popup the user has panned away from', () => {
    const { popups, store, panBy, show } = setup();
    show();
    vi.advanceTimersByTime(SETTLED_MS);
    popupRect = new DOMRect(4000, 200, 300, 200);
    findFreeShift.mockReturnValue({ dx: -3500, dy: 0 });
    store.setState({ openPanelIds: ['charts'] });
    vi.advanceTimersByTime(SETTLED_MS);
    expect(panBy).not.toHaveBeenCalled();
    popups.destroy();
  });
});
