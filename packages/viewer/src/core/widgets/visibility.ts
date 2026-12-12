import { createContext, useContext } from 'react';

/**
 * Whether the widget is on screen. Containers that keep a widget mounted
 * while hiding it (closed floating panels, inactive tabs, a collapsed dock)
 * set it to `false`, so widgets can pause work nobody can see, such as
 * re-querying on every map move.
 */
export const WidgetVisibilityContext = createContext(true);

/** Whether the widget rendering this is currently on screen. */
export function useWidgetVisible(): boolean {
  return useContext(WidgetVisibilityContext);
}
