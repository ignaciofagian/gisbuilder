import {
  LAYOUT_THEME_IDS,
  parseAppConfig,
  type AppConfig,
  type WidgetInstanceInput,
} from '@ignaciofagian/gisbuilder-config';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { PuzzleIcon } from 'lucide-react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { useLayoutSlots } from '@/app/use-layout-slots';
import { TooltipProvider } from '@/components/ui/tooltip';
import { createViewerStore } from '@/core/store/viewer-store';
import { WidgetRegistry } from '@/core/widgets/registry';
import { resolveWidgets } from '@/core/widgets/resolve';
import { defineWidget } from '@/core/widgets/types';
import { useWidgetVisible } from '@/core/widgets/visibility';
import { createDefaultLayoutThemeRegistry } from './index';
import type { LayoutTheme } from './types';

const fakeWidget = defineWidget({
  type: 'fake',
  title: 'Fake',
  icon: PuzzleIcon,
  configSchema: z.object({}),
  placements: ['panel', 'dock'],
  component: function FakeWidget({ instance }) {
    return <p data-visible={String(useWidgetVisible())}>Body of {instance.id}</p>;
  },
});

const WIDGETS: WidgetInstanceInput[] = [
  { id: 'layers', type: 'fake', title: 'Layers', placement: { type: 'panel', order: 0 } },
  { id: 'legend', type: 'fake', title: 'Legend', placement: { type: 'panel', order: 1 } },
  { id: 'table', type: 'fake', title: 'Table', placement: { type: 'dock', order: 0 } },
  { id: 'chart', type: 'fake', title: 'Chart', placement: { type: 'dock', order: 1 } },
];

function makeConfig(widgets: WidgetInstanceInput[] = WIDGETS, layout?: Record<string, unknown>): AppConfig {
  const result = parseAppConfig({
    schemaVersion: 1,
    app: { title: 'Theme test' },
    ...(layout ? { layout } : {}),
    map: {
      initialView: { center: [0, 0], zoom: 2 },
      basemaps: [
        { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
      ],
      activeBasemapId: 'osm',
    },
    widgets,
  });
  if (!result.success) throw new Error(result.issues.join('\n'));
  return result.data;
}

function Harness({
  theme,
  widgets: inputs,
  layout,
}: {
  theme: LayoutTheme;
  widgets?: WidgetInstanceInput[];
  layout?: Record<string, unknown>;
}) {
  const [config] = useState(() => makeConfig(inputs, layout));
  const [store] = useState(() => createViewerStore(config));
  const [widgets] = useState(() => resolveWidgets(config.widgets, new WidgetRegistry().register(fakeWidget)));
  const slots = useLayoutSlots({
    config,
    store,
    theme,
    widgets,
    map: <div data-testid="map" />,
    mapReady: true,
    appActions: <button type="button">App action</button>,
  });
  const Layout = theme.component;
  return (
    <TooltipProvider>
      <Layout slots={slots} />
    </TooltipProvider>
  );
}

beforeAll(() => {
  vi.stubGlobal(
    'matchMedia',
    (query: string): MediaQueryList =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) satisfies MediaQueryList,
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
});

afterEach(cleanup);

const registry = createDefaultLayoutThemeRegistry();

/** Visible as far as the DOM is concerned (no hidden ancestor; jsdom has no layout). */
function isShown(element: HTMLElement): boolean {
  return element.closest('[hidden]') === null;
}

/** What the widget itself is told (`useWidgetVisible`) about being on screen. */
function toldVisible(body: HTMLElement): boolean {
  return body.dataset.visible === 'true';
}

/** Closes the front panel: its close button, or collapsing the sidebar in the Tab theme (no close button). */
function closeFrontPanel(): void {
  const close = screen.queryAllByRole('button', { name: 'Close panel' })[0];
  fireEvent.click(close ?? screen.getByRole('button', { name: 'Collapse sidebar' }));
}

describe.each(LAYOUT_THEME_IDS)('%s layout theme', (id) => {
  const theme = registry.get(id)!;
  // The dashboard shows its panel widgets as cards in a grid instead of opening them from launchers.
  const opensPanels = id !== 'dashboard';

  it('shows the app actions next to the title', () => {
    render(<Harness theme={theme} />);
    expect(screen.getAllByRole('button', { name: 'App action' })).toHaveLength(1);
  });

  it.runIf(opensPanels)('renders the map once and opens, closes and keeps panels mounted', () => {
    render(<Harness theme={theme} />);
    expect(screen.getAllByTestId('map')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    const body = screen.getByText('Body of layers');
    expect(isShown(body)).toBe(true);
    expect(toldVisible(body)).toBe(true);
    expect(screen.getByRole('button', { name: 'Layers' }).getAttribute('aria-pressed')).toBe('true');

    closeFrontPanel();
    expect(isShown(screen.getByText('Body of layers'))).toBe(false);
    expect(toldVisible(screen.getByText('Body of layers'))).toBe(false);
    expect(screen.getByRole('button', { name: 'Layers' }).getAttribute('aria-pressed')).toBe('false');
  });

  it.runIf(opensPanels)(
    `shows ${theme.panelMode === 'multiple' ? 'several panels' : 'one panel'} at a time`,
    () => {
      render(<Harness theme={theme} />);
      fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
      fireEvent.click(screen.getByRole('button', { name: 'Legend' }));
      expect(isShown(screen.getByText('Body of legend'))).toBe(true);
      if (theme.panelMode === 'multiple') expect(isShown(screen.getByText('Body of layers'))).toBe(true);
      else expect(isShown(screen.getByText('Body of layers'))).toBe(false);
    },
  );

  it('hosts dock widgets in a tabbed, collapsible drawer', () => {
    render(<Harness theme={theme} />);
    const drawer = screen.getByRole('region', { name: 'Data drawer' });
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Chart' }));
    expect(within(drawer).getByRole('tab', { name: 'Chart' }).getAttribute('aria-selected')).toBe('true');
    expect(isShown(screen.getByText('Body of chart'))).toBe(true);
    expect(toldVisible(screen.getByText('Body of chart'))).toBe(true);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Collapse drawer' }));
    expect(isShown(screen.getByText('Body of chart'))).toBe(false);
    expect(toldVisible(screen.getByText('Body of chart'))).toBe(false);
  });
});

describe.each(['dart', 'launchpad'] as const)('%s floating panels', (id) => {
  const theme = registry.get(id)!;

  it('minimizes a panel to a square and restores it', () => {
    render(<Harness theme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Minimize panel' }));
    expect(isShown(screen.getByText('Body of layers'))).toBe(false);
    // Still open: the widget keeps running while minimized.
    expect(screen.getByRole('button', { name: 'Layers' }).getAttribute('aria-pressed')).toBe('true');

    const restore = screen.getByRole('button', { name: 'Restore Layers panel' });
    expect(document.activeElement).toBe(restore);
    fireEvent.click(restore);
    expect(isShown(screen.getByText('Body of layers'))).toBe(true);
  });

  it('is resizable and has no maximize button on wide screens', () => {
    render(<Harness theme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    expect(screen.getByRole('button', { name: 'Resize Layers panel with the arrow keys' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Maximize panel' })).toBeNull();
  });

  it('places each new panel apart from the previous one', () => {
    render(<Harness theme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Legend' }));
    const style = (panelId: string): string =>
      document.querySelector<HTMLElement>(`[data-panel-id="${panelId}"]`)!.style.cssText;
    expect(style('layers')).not.toBe(style('legend'));
  });
});

describe.each(['foldable', 'jewelry-box'] as const)('%s docked panel', (id) => {
  const theme = registry.get(id)!;

  it('folds to a strip and unfolds, without a maximize button on wide screens', () => {
    render(<Harness theme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Layers' }));
    expect(screen.queryByRole('button', { name: 'Maximize panel' })).toBeNull();
    // Folding hides the panel with a class (it stays open), so check the class rather than `hidden`.
    const folded = (): boolean =>
      screen.getByText('Body of layers').closest('[data-panel-id]')!.classList.contains('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Fold panel' }));
    expect(folded()).toBe(true);
    expect(screen.getByRole('button', { name: 'Layers' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Unfold Layers panel' }));
    expect(folded()).toBe(false);
  });
});

describe('dashboard layout theme grid', () => {
  const theme = registry.get('dashboard')!;

  it('shows every panel widget at once in cards beside the map', () => {
    render(<Harness theme={theme} />);
    expect(screen.getAllByTestId('map')).toHaveLength(1);
    expect(isShown(screen.getByText('Body of layers'))).toBe(true);
    expect(isShown(screen.getByText('Body of legend'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Close panel' })).toBeNull();
  });

  it('shows several widgets of one card as tabs', () => {
    render(
      <Harness
        theme={theme}
        layout={{
          theme: 'dashboard',
          dashboard: {
            type: 'row',
            children: [{ type: 'widgets', widgetIds: ['layers', 'legend'] }, { type: 'map' }],
          },
        }}
      />,
    );
    expect(isShown(screen.getByText('Body of layers'))).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Legend' }));
    expect(isShown(screen.getByText('Body of legend'))).toBe(true);
    expect(isShown(screen.getByText('Body of layers'))).toBe(false);
  });

  it('opens the panel widgets left out of the grid from the header', () => {
    render(
      <Harness
        theme={theme}
        layout={{
          theme: 'dashboard',
          dashboard: { type: 'row', children: [{ type: 'widgets', widgetIds: ['layers'] }, { type: 'map' }] },
        }}
      />,
    );
    expect(screen.queryByText('Body of legend')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Legend' }));
    expect(isShown(screen.getByText('Body of legend'))).toBe(true);
    expect(isShown(screen.getByText('Body of layers'))).toBe(true);
  });
});

describe('tab layout theme sidebar', () => {
  const theme = registry.get('tab')!;
  const panelWidgets = (count: number, openOnStart?: string): WidgetInstanceInput[] =>
    Array.from({ length: count }, (_, index) => ({
      id: `w${index}`,
      type: 'fake',
      title: `Widget ${index}`,
      placement: { type: 'panel', order: index, openOnStart: `w${index}` === openOnStart },
    }));

  it('starts collapsed and has no close button', () => {
    render(<Harness theme={theme} />);
    expect(screen.getByRole('button', { name: 'Expand sidebar' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(isShown(screen.getByText('Body of layers'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Close panel' })).toBeNull();
  });

  it('starts expanded on the widget that opens on start', () => {
    render(<Harness theme={theme} widgets={panelWidgets(3, 'w1')} />);
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeTruthy();
    expect(isShown(screen.getByText('Body of w1'))).toBe(true);
  });

  it('reopens the last tab when expanded again', () => {
    render(<Harness theme={theme} />);
    fireEvent.click(screen.getByRole('button', { name: 'Legend' }));
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(isShown(screen.getByText('Body of legend'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(isShown(screen.getByText('Body of legend'))).toBe(true);
  });

  it('shows four tabs plus "more" beyond five widgets', () => {
    render(<Harness theme={theme} widgets={panelWidgets(6)} />);
    const toolbar = screen.getByRole('toolbar', { name: 'Panels' });
    expect(within(toolbar).getAllByRole('button')).toHaveLength(5);
    expect(within(toolbar).getByRole('button', { name: 'More widgets' })).toBeTruthy();
    expect(within(toolbar).queryByRole('button', { name: 'Widget 4' })).toBeNull();
  });

  it('shows five tabs without "more"', () => {
    render(<Harness theme={theme} widgets={panelWidgets(5)} />);
    const toolbar = screen.getByRole('toolbar', { name: 'Panels' });
    expect(within(toolbar).getAllByRole('button')).toHaveLength(5);
    expect(within(toolbar).queryByRole('button', { name: 'More widgets' })).toBeNull();
  });
});
