import { useSyncExternalStore } from 'react';

/**
 * A tiny hash router for the builder's pages. Hash URLs (`#/edit/widgets`)
 * keep the builder deployable as plain static files under any sub-path, like
 * the viewer: no server rewrite rules are needed, and the preview page stays
 * a separate file next to it.
 *
 * Routes:
 *   #/                          start page (new app, open, continue)
 *   #/edit/<section>            the editor on a section
 *   #/edit/widgets/<id>         … with a widget open in the inspector
 *   #/edit/map/layer/<id>       … with a layer open in the inspector
 *   #/edit/map/group/<id>       … with a layer group open in the inspector
 *   #/edit/basemaps/<id>        … with a basemap open in the inspector
 */
export const SECTIONS = ['map', 'basemaps', 'widgets', 'theme', 'app-info'] as const;
export type Section = (typeof SECTIONS)[number];

/** What the inspector (the right-hand panel) is showing. */
export type Selection = { kind: 'widget' | 'layer' | 'group' | 'basemap'; id: string };

export type Route =
  | { page: 'start' }
  | { page: 'editor'; section: Section; selection?: Selection }
  | { page: 'not-found'; path: string };

export const DEFAULT_SECTION: Section = 'map';

const isSection = (value: string | undefined): value is Section => SECTIONS.includes(value as Section);

function parseSelection(section: Section, rest: string[]): Selection | undefined | null {
  if (rest.length === 0) return undefined;
  if (section === 'widgets' && rest.length === 1) return { kind: 'widget', id: rest[0]! };
  if (section === 'basemaps' && rest.length === 1) return { kind: 'basemap', id: rest[0]! };
  if (section === 'map' && rest.length === 2 && (rest[0] === 'layer' || rest[0] === 'group')) {
    return { kind: rest[0], id: rest[1]! };
  }
  return null; // not a valid selection for the section
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { page: 'start' };
  const [root, section, ...rest] = parts;
  if (root === 'edit') {
    if (section === undefined) return { page: 'editor', section: DEFAULT_SECTION };
    if (isSection(section)) {
      const selection = parseSelection(section, rest);
      if (selection === undefined) return { page: 'editor', section };
      if (selection !== null) return { page: 'editor', section, selection };
    }
  }
  return { page: 'not-found', path };
}

export function routeHref(route: Route): string {
  switch (route.page) {
    case 'start':
      return '#/';
    case 'editor': {
      const { section, selection } = route;
      if (!selection) return `#/edit/${section}`;
      const id = encodeURIComponent(selection.id);
      return selection.kind === 'layer' || selection.kind === 'group'
        ? `#/edit/${section}/${selection.kind}/${id}`
        : `#/edit/${section}/${id}`;
    }
    case 'not-found':
      return `#${route.path}`;
  }
}

const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((listener) => listener());
window.addEventListener('hashchange', notify);

/** Goes to a route. `replace` swaps the current history entry (redirects) instead of adding one. */
export function navigate(route: Route, { replace = false }: { replace?: boolean } = {}): void {
  const href = routeHref(route);
  if (window.location.hash === href) return;
  if (replace) {
    window.history.replaceState(window.history.state, '', href);
    notify(); // replaceState does not fire `hashchange`
  } else {
    window.location.hash = href;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getHash = (): string => window.location.hash;

/** The current route; re-renders on navigation (links, back/forward, `navigate`). */
export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, getHash));
}

// Shortcuts used across the editor.
export const goToSection = (section: Section): void => navigate({ page: 'editor', section });
export const goToStart = (): void => navigate({ page: 'start' });
export const openWidgetSettings = (id: string): void =>
  navigate({ page: 'editor', section: 'widgets', selection: { kind: 'widget', id } });
export const openLayer = (id: string): void =>
  navigate({ page: 'editor', section: 'map', selection: { kind: 'layer', id } });
export const openGroup = (id: string): void =>
  navigate({ page: 'editor', section: 'map', selection: { kind: 'group', id } });
export const openBasemap = (id: string): void =>
  navigate({ page: 'editor', section: 'basemaps', selection: { kind: 'basemap', id } });
/** Closes the inspector, staying on the section. */
export const closeInspector = (): void => {
  const route = parseRoute(window.location.hash);
  if (route.page === 'editor') navigate({ page: 'editor', section: route.section }, { replace: true });
};
