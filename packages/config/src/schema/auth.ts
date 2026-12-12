import { z } from 'zod';

const HttpsUrlSchema = z.url({ protocol: /^https$/, message: 'Must be an https:// URL' });

/**
 * ArcGIS Online or ArcGIS Enterprise portal. Services federated with the portal
 * are accessed with the portal sign-in.
 */
export const AuthPortalSchema = z.object({
  /** Portal root, e.g. `https://www.arcgis.com` or `https://gis.example.com/portal`. */
  url: HttpsUrlSchema,
  /**
   * Client id of an OAuth 2.0 app registered in the portal (WAB `appId`). Its
   * redirect URIs must include the viewer's `oauth-callback.html`. Without it,
   * users sign in with a username and password form (built-in accounts only).
   */
  clientId: z.string().min(1).optional(),
});

/** Stand-alone ArcGIS Server (not federated) using its own token service. */
export const AuthServerSchema = z.object({
  /** Server root, e.g. `https://gis.example.com/arcgis`. */
  url: HttpsUrlSchema,
  /** Defaults to the `tokenServicesUrl` reported by `<url>/rest/info`. */
  tokenServiceUrl: HttpsUrlSchema.optional(),
});

/**
 * ArcGIS Location Platform API key. Keys in `app.json` are public: restrict
 * them by referrer and scope in the developer dashboard.
 */
export const AuthApiKeySchema = z.object({
  key: z.string().min(1),
  /** The key is only sent to URLs starting with one of these prefixes. */
  urlPrefixes: z.array(z.url()).min(1),
});

/**
 * Forwarding proxy, compatible with Esri's resource-proxy (`<proxy>?<url>`).
 * Typical use: the proxy holds service-account credentials so end users never
 * sign in, or it adds CORS headers to old servers.
 */
export const AuthProxySchema = z.object({
  url: z.string().min(1),
  /** Send every request through the proxy, not only those matching `rules`. */
  alwaysUseProxy: z.boolean().default(false),
  rules: z
    .array(
      z.object({
        urlPrefix: z.string().min(1),
        /** Proxy for this prefix; defaults to `url`. */
        proxyUrl: z.string().min(1).optional(),
      }),
    )
    .default([]),
});

export const AuthSchema = z.object({
  portals: z.array(AuthPortalSchema).default([]),
  servers: z.array(AuthServerSchema).default([]),
  apiKeys: z.array(AuthApiKeySchema).default([]),
  proxy: AuthProxySchema.optional(),
  /**
   * `on-demand`: ask users to sign in when a secured resource is requested.
   * `on-start`: sign in to the first portal before the map loads.
   */
  signIn: z.enum(['on-demand', 'on-start']).default('on-demand'),
  /** Where sign-in sessions are kept: the browser tab, the browser, or nowhere. */
  persistence: z.enum(['session', 'local', 'none']).default('session'),
  /**
   * How tokens are sent to ArcGIS services. `header` (`X-Esri-Authorization`)
   * keeps tokens out of URLs and logs but needs ArcGIS Server 10.6+ and CORS.
   */
  tokenTransport: z.enum(['query', 'header']).default('query'),
  /** OAuth redirect page, relative to the viewer. */
  oauthCallbackUrl: z.string().min(1).default('./oauth-callback.html'),
});

export type Auth = z.infer<typeof AuthSchema>;
export type AuthInput = z.input<typeof AuthSchema>;
export type AuthPortal = z.infer<typeof AuthPortalSchema>;
export type AuthServer = z.infer<typeof AuthServerSchema>;
export type AuthProxy = z.infer<typeof AuthProxySchema>;
