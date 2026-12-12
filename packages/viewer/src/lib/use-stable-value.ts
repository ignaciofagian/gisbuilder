import { useState } from 'react';

/**
 * Returns the same reference as long as the value has the same JSON content.
 * Configs are replaced by new objects on every change in the builder preview:
 * effects that depend on a part of the config should only re-run when that
 * part really changed (for example, not recreate a map while a title is typed).
 */
export function useStableValue<T>(value: T): T {
  const json = JSON.stringify(value) ?? '';
  const [stable, setStable] = useState({ value, json });
  if (stable.json === json) return stable.value;
  // Adjusting state while rendering (instead of in an effect) returns the new value right away.
  setStable({ value, json });
  return value;
}
