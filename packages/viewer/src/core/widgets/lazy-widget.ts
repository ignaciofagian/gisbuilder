import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any props, as React.lazy accepts.
type AnyComponent = ComponentType<any>;

/** A `React.lazy` component whose code can also be fetched ahead of its first render. */
export type PreloadableComponent<T extends AnyComponent> = LazyExoticComponent<T> & {
  preload: () => Promise<unknown>;
};

/**
 * Like `React.lazy`, plus `preload()`. The viewer preloads the widgets of an
 * app while the map is starting, so their code is ready when they first render
 * instead of being requested only then.
 */
export function lazyWidget<T extends AnyComponent>(
  load: () => Promise<{ default: T }>,
): PreloadableComponent<T> {
  let loading: Promise<{ default: T }> | undefined;
  const loadOnce = () => (loading ??= load());
  return Object.assign(lazy(loadOnce), { preload: loadOnce });
}

/** Starts loading a component made with `lazyWidget`; does nothing for any other component. */
export function preloadComponent(component: unknown): void {
  const preload = (component as { preload?: unknown } | null)?.preload;
  if (typeof preload === 'function') void (preload as () => Promise<unknown>)().catch(() => undefined);
}
