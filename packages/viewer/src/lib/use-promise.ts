import { useEffect, useState } from 'react';
import { errorMessage } from './async';

export type PromiseState<T> =
  { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error'; error: string };

const LOADING = { status: 'loading' } as const;

/**
 * The result of `load(key)`, loaded again when `key` changes. `load` should be
 * a stable (module level or memoized) function, typically a cached request.
 * A `null` key loads nothing and stays `loading`.
 */
export function usePromise<T>(key: string | null, load: (key: string) => Promise<T>): PromiseState<T> {
  const [result, setResult] = useState<{ key: string; state: PromiseState<T> } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let active = true;
    load(key).then(
      (value) => active && setResult({ key, state: { status: 'ready', value } }),
      (error: unknown) =>
        active && setResult({ key, state: { status: 'error', error: errorMessage(error) } }),
    );
    return () => {
      active = false;
    };
  }, [key, load]);
  return result && result.key === key ? result.state : LOADING;
}
