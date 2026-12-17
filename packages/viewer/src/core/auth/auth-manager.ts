import type { Auth, AuthPortal } from '@ignaciofagian/gisbuilder-config';
import type * as ArcGisRest from '@esri/arcgis-rest-request';
import type { ArcGISIdentityManager } from '@esri/arcgis-rest-request';
import type { NetworkInterceptor, PreparedRequest } from './network';
import {
  hasUrlPrefix,
  isArcGisOnline,
  proxyFor,
  serverRootOf,
  throughProxy,
  withTokenParam,
} from './url-rules';
import { trimTrailingSlash } from '@/lib/url';

export const ARCGIS_ONLINE_URL = 'https://www.arcgis.com';
/** Sessions are stored per app folder: apps on one server do not share sign-ins. */
const STORAGE_PREFIX = 'gisbuilder.auth.v2:';
/** Shared by every app and could hold portal passwords: removed on start. */
const LEGACY_STORAGE_KEY = 'gisbuilder.auth.v1';
/** Values the OAuth callback page needs to finish a popup sign-in. Not secret. */
export const OAUTH_PENDING_KEY = 'gisbuilder.oauth.pending';
/** Lifetime requested for stand-alone server tokens, in minutes. */
const SERVER_TOKEN_MINUTES = 8 * 60;

export type SignInTarget =
  | { kind: 'portal'; id: string; label: string; portalUrl: string; clientId?: string }
  | { kind: 'server'; id: string; label: string; serverRoot: string; tokenServiceUrl: string };

/** Reasons a sign-in can fail that the sign-in UI shows in the user's language. */
export type SignInErrorCode = 'windowBlocked' | 'insecureTokenService' | 'invalidCredentials';

/** A sign-in failure with a known cause. The message stays in English (logs). */
export class SignInError extends Error {
  readonly code: SignInErrorCode;

  constructor(code: SignInErrorCode, message: string) {
    super(message);
    this.name = 'SignInError';
    this.code = code;
  }
}

/** What the sign-in UI can do; each call resolves once the user is signed in. */
export interface SignInActions {
  /** OAuth 2.0 popup. Must be called from a user gesture (click), or browsers block the popup. */
  oauth(): Promise<void>;
  password(username: string, password: string): Promise<void>;
}

/** UI asking the user to sign in. Resolves true once signed in, false if the user cancels. */
export interface SignInPrompt {
  request(target: SignInTarget, actions: SignInActions): Promise<boolean>;
}

export interface AuthSession {
  id: string;
  label: string;
  username: string;
}

export interface AuthSnapshot {
  sessions: readonly AuthSession[];
  /** Portals the user can sign in to explicitly (account widget). */
  portals: readonly AuthPortal[];
}

interface ServerToken {
  token: string;
  expires: number;
  username: string;
}

interface StoredState {
  identities: string[];
  servers: Record<string, ServerToken>;
}

function portalSharingUrl(portalUrl: string): string {
  return `${trimTrailingSlash(portalUrl)}/sharing/rest`;
}

/** Portal URL without `/sharing/rest`, lowercase and without a trailing slash. */
function normalizePortalUrl(url: string): string {
  return trimTrailingSlash(url.trim().toLowerCase()).replace(/\/sharing(?:\/rest)?$/, '');
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function hostLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

const EMPTY_SNAPSHOT: AuthSnapshot = { sessions: [], portals: [] };

/**
 * Manages access to secured ArcGIS content:
 * - ArcGIS Online / Enterprise portals through `ArcGISIdentityManager` (OAuth 2.0 with PKCE,
 *   tokens for federated servers, refresh), from Esri's `@esri/arcgis-rest-request`.
 * - Stand-alone ArcGIS Servers through their token service.
 * - API keys and resource-proxy rules from the config.
 *
 * Tokens are only attached over HTTPS to the portal (or `arcgis.com` hosts for
 * ArcGIS Online), to servers that name the portal as their owner (with a server
 * token the portal issues), to signed-in stand-alone servers and to the URL
 * prefixes of API keys: never to other hosts.
 */
/**
 * Esri's identity manager, downloaded when someone signs in to a portal or a
 * saved portal session is restored, not with every app.
 */
function loadArcGisRest(): Promise<typeof ArcGisRest> {
  return import('@esri/arcgis-rest-request');
}

export class AuthManager implements NetworkInterceptor {
  private config: Auth | undefined;
  private configKey = '';
  private readonly prompt: SignInPrompt;
  private readonly identities = new Map<string, ArcGISIdentityManager>();
  private readonly serverTokens = new Map<string, ServerToken>();
  /** Last token resolved per server root, for synchronous tile requests. */
  private readonly resolved = new Map<string, string>();
  /** Server tokens issued by a portal, keyed `portal|serverRoot`. */
  private readonly federated = new Map<string, ServerToken>();
  /** `portal|serverRoot` pairs known not to be federated. */
  private readonly unrelated = new Set<string>();
  private readonly declined = new Set<string>();
  private readonly pending = new Map<string, Promise<boolean>>();
  private readonly listeners = new Set<() => void>();
  private snapshot: AuthSnapshot = EMPTY_SNAPSHOT;

  constructor(prompt: SignInPrompt) {
    this.prompt = prompt;
  }

  // -------------------------------------------------------------------------
  // Configuration and state
  // -------------------------------------------------------------------------

  /** Applies the app's auth config; restores saved sessions and signs in on start when configured. */
  async configure(config: Auth | undefined): Promise<void> {
    const key = JSON.stringify(config ?? null);
    if (key === this.configKey) return;
    this.configKey = key;
    this.config = config;
    this.identities.clear();
    this.serverTokens.clear();
    this.resolved.clear();
    this.federated.clear();
    this.unrelated.clear();
    this.declined.clear();
    await this.restore();
    this.publish();

    const firstPortal = config?.portals[0];
    if (
      config?.signIn === 'on-start' &&
      firstPortal &&
      !this.identities.has(this.portalKey(firstPortal.url))
    ) {
      await this.signIn(firstPortal.url);
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): AuthSnapshot => this.snapshot;

  /** Explicit sign-in (e.g. from an account menu). */
  signIn(portalUrl?: string): Promise<boolean> {
    const portal = this.config?.portals.find(
      (candidate) => !portalUrl || hasUrlPrefix(portalUrl, candidate.url),
    ) ?? {
      url: portalUrl ?? ARCGIS_ONLINE_URL,
    };
    return this.ask(this.portalTarget(portal));
  }

  /** Revokes OAuth tokens where possible and forgets every session. */
  async signOut(): Promise<void> {
    await Promise.allSettled([...this.identities.values()].map((identity) => identity.signOut()));
    this.identities.clear();
    this.serverTokens.clear();
    this.resolved.clear();
    this.federated.clear();
    this.unrelated.clear();
    this.declined.clear();
    this.storage()?.removeItem(this.storageKey());
    this.publish();
  }

  // -------------------------------------------------------------------------
  // NetworkInterceptor
  // -------------------------------------------------------------------------

  async prepare(url: string): Promise<PreparedRequest> {
    const proxy = proxyFor(url, this.config?.proxy);
    // The proxy holds its own credentials; tokens are never sent through it.
    if (proxy) return { url: throughProxy(url, proxy) };
    const token = await this.tokenFor(url);
    return token ? this.attach(url, token) : { url };
  }

  transform(url: string): PreparedRequest {
    const proxy = proxyFor(url, this.config?.proxy);
    if (proxy) return { url: throughProxy(url, proxy) };
    const token = this.apiKeyFor(url) ?? this.cachedToken(url);
    return token ? this.attach(url, token) : { url };
  }

  async recover(url: string): Promise<boolean> {
    const root = serverRootOf(url);
    if (!root) return false;
    this.resolved.delete(root);

    // Expired OAuth session: refresh silently before bothering the user.
    for (const identity of this.identities.values()) {
      if (identity.canRefresh && identity.tokenExpires && identity.tokenExpires.getTime() < Date.now()) {
        try {
          await identity.refreshCredentials();
          this.persist();
          return true;
        } catch {
          // Fall through to an interactive sign-in.
        }
      }
    }
    this.serverTokens.delete(root);

    const target = await this.resolveTarget(url, root);
    return target ? this.ask(target) : false;
  }

  // -------------------------------------------------------------------------
  // Tokens
  // -------------------------------------------------------------------------

  private apiKeyFor(url: string): string | undefined {
    return this.config?.apiKeys.find((apiKey) =>
      apiKey.urlPrefixes.some((prefix) => hasUrlPrefix(url, prefix)),
    )?.key;
  }

  private cachedToken(url: string): string | undefined {
    const root = serverRootOf(url);
    if (!root) return undefined;
    const server = this.serverTokens.get(root);
    if (server && server.expires > Date.now()) return server.token;
    return this.resolved.get(root);
  }

  private async tokenFor(url: string): Promise<string | undefined> {
    const apiKey = this.apiKeyFor(url);
    if (apiKey) return apiKey;
    const root = serverRootOf(url);
    if (!root) return undefined;

    const server = this.serverTokens.get(root);
    if (server && server.expires > Date.now()) return server.token;

    for (const [portalKey, identity] of this.identities) {
      const token = await this.identityTokenFor(portalKey, identity, url, root);
      if (token) {
        this.resolved.set(root, token);
        return token;
      }
    }
    return undefined;
  }

  /**
   * Token of a portal session for `url`, or undefined when the session does not
   * cover it. Hosts are checked here rather than by `getToken` of Esri's identity
   * manager, which matches portals with loose patterns and trusts the
   * `owningSystemUrl` a server reports about itself.
   */
  private async identityTokenFor(
    portalKey: string,
    identity: ArcGISIdentityManager,
    url: string,
    root: string,
  ): Promise<string | undefined> {
    if (!isHttps(url)) return undefined;
    // `identity.portal` is the portal's own URL, so Esri returns the portal token.
    if (isArcGisOnline(portalKey)) {
      return isArcGisOnline(url) ? identity.getToken(identity.portal) : undefined;
    }
    if (hasUrlPrefix(url, portalKey)) return identity.getToken(identity.portal);
    return this.federatedToken(portalKey, identity, root);
  }

  /**
   * Server token for a server federated with an ArcGIS Enterprise portal. The
   * server must name exactly this portal as its owner, and the token is
   * generated by the portal: the portal token is only ever sent to the portal.
   */
  private async federatedToken(
    portalKey: string,
    identity: ArcGISIdentityManager,
    root: string,
  ): Promise<string | undefined> {
    const pair = `${portalKey}|${root}`;
    if (this.unrelated.has(pair)) return undefined;
    const cached = this.federated.get(pair);
    if (cached && cached.expires > Date.now()) return cached.token;
    try {
      const info = (await (await fetch(`${root}/rest/info?f=json`)).json()) as { owningSystemUrl?: string };
      if (!info.owningSystemUrl || normalizePortalUrl(info.owningSystemUrl) !== portalKey) {
        this.unrelated.add(pair);
        return undefined;
      }
      const portalToken = await identity.getToken(identity.portal);
      const body = new URLSearchParams({
        token: portalToken,
        serverUrl: root,
        expiration: String(SERVER_TOKEN_MINUTES),
        f: 'json',
      });
      const response = await fetch(`${portalSharingUrl(portalKey)}/generateToken`, { method: 'POST', body });
      const result = (await response.json()) as { token?: string; expires?: number };
      if (!result.token) {
        this.unrelated.add(pair);
        return undefined;
      }
      // Renewed five minutes early, like Esri's identity manager.
      const expires = (result.expires ?? Date.now() + SERVER_TOKEN_MINUTES * 60_000) - 5 * 60_000;
      this.federated.set(pair, { token: result.token, expires, username: identity.username ?? '' });
      return result.token;
    } catch {
      this.unrelated.add(pair);
      return undefined;
    }
  }

  private attach(url: string, token: string): PreparedRequest {
    return this.config?.tokenTransport === 'header'
      ? { url, headers: { 'X-Esri-Authorization': `Bearer ${token}` } }
      : { url: withTokenParam(url, token) };
  }

  // -------------------------------------------------------------------------
  // Sign-in
  // -------------------------------------------------------------------------

  private portalKey(portalUrl: string): string {
    return trimTrailingSlash(portalUrl).toLowerCase();
  }

  private portalTarget(portal: Pick<AuthPortal, 'url'> & { clientId?: string }): SignInTarget {
    const configured = this.config?.portals.find(
      (candidate) => this.portalKey(candidate.url) === this.portalKey(portal.url),
    );
    const clientId = configured?.clientId ?? portal.clientId;
    return {
      kind: 'portal',
      id: this.portalKey(portal.url),
      label: isArcGisOnline(portal.url) ? 'ArcGIS Online' : hostLabel(portal.url),
      portalUrl: trimTrailingSlash(portal.url),
      ...(clientId ? { clientId } : {}),
    };
  }

  /** Works out who can issue a token for `url`: a portal (federated or Online) or a stand-alone server. */
  private async resolveTarget(url: string, root: string): Promise<SignInTarget | null> {
    const config = this.config;
    const server = config?.servers.find((candidate) => hasUrlPrefix(url, candidate.url));
    if (server?.tokenServiceUrl) {
      return {
        kind: 'server',
        id: root,
        label: hostLabel(root),
        serverRoot: root,
        tokenServiceUrl: server.tokenServiceUrl,
      };
    }
    if (isArcGisOnline(url)) {
      return this.portalTarget(
        config?.portals.find((portal) => isArcGisOnline(portal.url)) ?? { url: ARCGIS_ONLINE_URL },
      );
    }
    if (/\/sharing\//i.test(new URL(url).pathname)) {
      return this.portalTarget(
        config?.portals.find((portal) => hasUrlPrefix(url, portal.url)) ?? { url: root },
      );
    }

    type ServerInfo = {
      owningSystemUrl?: string;
      authInfo?: { isTokenBasedSecurity?: boolean; tokenServicesUrl?: string };
    };
    let info: ServerInfo;
    try {
      info = (await (await fetch(`${root}/rest/info?f=json`)).json()) as ServerInfo;
    } catch {
      return null;
    }
    if (info.owningSystemUrl) {
      const owner = normalizePortalUrl(info.owningSystemUrl);
      const configured = config?.portals.find((portal) => normalizePortalUrl(portal.url) === owner);
      if (configured) return this.portalTarget(configured);
      // A server names its own owner: credentials only go to an unconfigured owner
      // over HTTPS and on the server's own host.
      if (!isHttps(owner) || hostOf(owner) !== hostOf(root)) return null;
      return this.portalTarget({ url: owner });
    }
    const tokenServiceUrl = server?.tokenServiceUrl ?? info.authInfo?.tokenServicesUrl;
    if (info.authInfo?.isTokenBasedSecurity && tokenServiceUrl) {
      return { kind: 'server', id: root, label: hostLabel(root), serverRoot: root, tokenServiceUrl };
    }
    return null;
  }

  /** Shows the sign-in prompt once per target at a time; a cancelled target is not asked again this session. */
  private ask(target: SignInTarget): Promise<boolean> {
    if (this.declined.has(target.id)) return Promise.resolve(false);
    let pending = this.pending.get(target.id);
    if (!pending) {
      pending = this.prompt
        .request(target, {
          oauth: () => this.oauthSignIn(target),
          password: (username, password) => this.passwordSignIn(target, username, password),
        })
        .then((signedIn) => {
          if (!signedIn) this.declined.add(target.id);
          return signedIn;
        })
        .finally(() => this.pending.delete(target.id));
      this.pending.set(target.id, pending);
    }
    return pending;
  }

  private redirectUri(): string {
    return new URL(this.config?.oauthCallbackUrl ?? './oauth-callback.html', document.baseURI).href;
  }

  private async oauthSignIn(target: SignInTarget): Promise<void> {
    if (target.kind !== 'portal' || !target.clientId)
      throw new Error('OAuth sign-in needs a portal with a client id.');
    const options = {
      clientId: target.clientId,
      portal: portalSharingUrl(target.portalUrl),
      redirectUri: this.redirectUri(),
      popup: true,
      pkce: true,
    };
    localStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(options));
    const { ArcGISIdentityManager } = await loadArcGisRest();
    const identity = await ArcGISIdentityManager.beginOAuth2(options);
    if (!identity) throw new SignInError('windowBlocked', 'The sign-in window could not be opened.');
    this.addIdentity(target.portalUrl, identity);
  }

  private async passwordSignIn(target: SignInTarget, username: string, password: string): Promise<void> {
    if (target.kind === 'portal') {
      if (!isHttps(target.portalUrl))
        throw new SignInError('insecureTokenService', 'Credentials are only sent over HTTPS.');
      const { ArcGISIdentityManager } = await loadArcGisRest();
      const signedIn = await ArcGISIdentityManager.signIn({
        username,
        password,
        portal: portalSharingUrl(target.portalUrl),
        referer: window.location.origin,
      });
      // Keep the token only: the identity manager would otherwise hold the
      // password and write it to storage when the session is saved.
      const identity = new ArcGISIdentityManager({
        username: signedIn.username,
        token: signedIn.token,
        tokenExpires: signedIn.tokenExpires,
        portal: signedIn.portal,
        referer: window.location.origin,
      });
      this.addIdentity(target.portalUrl, identity);
      return;
    }
    if (!target.tokenServiceUrl.startsWith('https://'))
      throw new SignInError('insecureTokenService', 'Credentials are only sent over HTTPS.');
    const body = new URLSearchParams({
      username,
      password,
      client: 'referer',
      referer: window.location.origin,
      expiration: String(SERVER_TOKEN_MINUTES),
      f: 'json',
    });
    const response = await fetch(target.tokenServiceUrl, { method: 'POST', body });
    const result = (await response.json()) as {
      token?: string;
      expires?: number;
      error?: { message?: string };
    };
    if (!result.token) {
      if (result.error?.message) throw new Error(result.error.message);
      throw new SignInError('invalidCredentials', 'Invalid username or password.');
    }
    this.serverTokens.set(target.serverRoot, {
      token: result.token,
      expires: result.expires ?? Date.now() + SERVER_TOKEN_MINUTES * 60_000,
      username,
    });
    this.afterSignIn();
  }

  private addIdentity(portalUrl: string, identity: ArcGISIdentityManager): void {
    this.identities.set(this.portalKey(portalUrl), identity);
    this.afterSignIn();
  }

  private afterSignIn(): void {
    this.resolved.clear();
    this.federated.clear();
    this.unrelated.clear();
    this.declined.clear();
    this.persist();
    this.publish();
  }

  // -------------------------------------------------------------------------
  // Persistence and notifications
  // -------------------------------------------------------------------------

  private storage(): Storage | null {
    const persistence = this.config?.persistence ?? 'session';
    if (persistence === 'none' || typeof window === 'undefined') return null;
    return persistence === 'local' ? window.localStorage : window.sessionStorage;
  }

  /** Storage key of this app: sessions are kept per app folder (`/apps/<id>/`). */
  private storageKey(): string {
    const scope = typeof document === 'undefined' ? '/' : new URL('.', document.baseURI).pathname;
    return `${STORAGE_PREFIX}${scope}`;
  }

  private persist(): void {
    const storage = this.storage();
    if (!storage) return;
    const state: StoredState = {
      identities: [...this.identities.values()].map((identity) => {
        // Never store a password, even if an identity holds one.
        const { password: _password, ...stored } = JSON.parse(identity.serialize()) as Record<
          string,
          unknown
        >;
        return JSON.stringify(stored);
      }),
      servers: Object.fromEntries(this.serverTokens),
    };
    storage.setItem(this.storageKey(), JSON.stringify(state));
  }

  private async restore(): Promise<void> {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    const raw = this.storage()?.getItem(this.storageKey());
    if (!raw) return;
    try {
      const state = JSON.parse(raw) as StoredState;
      const { ArcGISIdentityManager } = state.identities?.length ? await loadArcGisRest() : {};
      for (const serialized of state.identities ?? []) {
        if (!ArcGISIdentityManager) break;
        const identity = ArcGISIdentityManager.deserialize(serialized);
        const expired =
          identity.tokenExpires && identity.tokenExpires.getTime() < Date.now() && !identity.canRefresh;
        if (!expired)
          this.identities.set(this.portalKey(identity.portal.replace(/\/sharing\/rest\/?$/i, '')), identity);
      }
      for (const [root, token] of Object.entries(state.servers ?? {})) {
        if (token.expires > Date.now()) this.serverTokens.set(root, token);
      }
    } catch {
      this.storage()?.removeItem(this.storageKey());
    }
  }

  private publish(): void {
    const sessions: AuthSession[] = [
      ...[...this.identities.entries()].map(([key, identity]) => ({
        id: key,
        label: isArcGisOnline(key) ? 'ArcGIS Online' : hostLabel(key),
        username: identity.username ?? 'Signed in',
      })),
      ...[...this.serverTokens.entries()].map(([root, token]) => ({
        id: root,
        label: hostLabel(root),
        username: token.username,
      })),
    ];
    this.snapshot = { sessions, portals: this.config?.portals ?? [] };
    for (const listener of this.listeners) listener();
  }
}
