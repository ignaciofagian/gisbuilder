/**
 * OAuth 2.0 redirect page for popup sign-in. It hands the authorization result
 * back to the viewer window, which finishes the PKCE exchange, then closes.
 * Register this page's URL as a redirect URI of the portal app (`clientId`).
 */
import { ArcGISIdentityManager, type IOAuth2Options } from '@esri/arcgis-rest-request';
import { OAUTH_PENDING_KEY } from '@/core/auth/auth-manager';

const pending = localStorage.getItem(OAUTH_PENDING_KEY);
const message = document.querySelector('p');

if (!pending) {
  if (message) message.textContent = 'No sign-in is in progress. You can close this window.';
} else {
  localStorage.removeItem(OAUTH_PENDING_KEY);
  ArcGISIdentityManager.completeOAuth2(JSON.parse(pending) as IOAuth2Options).catch((error: unknown) => {
    if (message)
      message.textContent = `Sign-in failed: ${error instanceof Error ? error.message : String(error)}`;
  });
}
