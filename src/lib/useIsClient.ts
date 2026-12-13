import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False during prerender and the hydration pass, true afterwards. This is the
 * old `useEffect(() => setMounted(true), [])` pattern, written the way React
 * 19's lint rules accept (no setState inside an effect).
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
