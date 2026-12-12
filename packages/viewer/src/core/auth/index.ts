import { useSyncExternalStore } from 'react';
import { AuthManager, type AuthSnapshot } from './auth-manager';
import { createDialogPrompt } from './dialog-prompt';
import { setNetworkInterceptor } from './network';

export { AuthManager, SignInError } from './auth-manager';
export type {
  AuthSession,
  AuthSnapshot,
  SignInActions,
  SignInErrorCode,
  SignInPrompt,
  SignInTarget,
} from './auth-manager';
export { httpFetch, transformMapRequest } from './network';

/**
 * The page's auth manager. Network access is page-wide (like `esriConfig` in
 * the ArcGIS Maps SDK), so there is one instance, installed as the network
 * interceptor on first import.
 */
export const authManager = new AuthManager(createDialogPrompt());
setNetworkInterceptor(authManager);

/** Signed-in sessions and configured portals, for account UIs. */
export function useAuth(): AuthSnapshot & {
  signIn: (portalUrl?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
} {
  const snapshot = useSyncExternalStore(authManager.subscribe, authManager.getSnapshot);
  return {
    ...snapshot,
    signIn: (portalUrl) => authManager.signIn(portalUrl),
    signOut: () => authManager.signOut(),
  };
}
