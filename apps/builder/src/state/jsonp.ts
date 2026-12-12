/**
 * Loads a public ArcGIS REST resource with JSONP, for servers that block
 * cross-origin requests (CORS) but answer `callback=`.
 *
 * The remote script never runs in the builder page: it runs in a sandboxed
 * frame (`allow-scripts` only, so its origin is opaque and it cannot reach the
 * page, its storage or its cookies). The frame sends back the JSON text; only
 * messages from that frame, with this request's nonce, are accepted, and the
 * text must parse as JSON.
 */
const TIMEOUT_MS = 30_000;

/** Requests that may go through JSONP: public `f=json` GETs over http(s), with no token. */
export function canUseJsonp(url: URL): boolean {
  return (
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    url.searchParams.get('f') === 'json' &&
    !url.searchParams.has('token') &&
    !url.searchParams.has('callback') &&
    url.username === '' &&
    url.password === ''
  );
}

/** Embeds a value in an inline script as a JavaScript literal. */
function literal(value: string): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function frameDocument(src: string, nonce: string): string {
  return `<!doctype html><meta charset="utf-8"><script>
(() => {
  const nonce = ${literal(nonce)};
  const send = (message) => parent.postMessage({ nonce, ...message }, '*');
  window.__gisbuilderJsonp = (data) => {
    try { send({ ok: true, text: JSON.stringify(data) }); } catch { send({ ok: false }); }
  };
  const script = document.createElement('script');
  script.src = ${literal(src)};
  script.onerror = () => send({ ok: false });
  script.onload = () => setTimeout(() => send({ ok: false }), 0);
  document.head.append(script);
})();
</script>`;
}

export function loadJsonp(href: string): Promise<unknown> {
  const url = new URL(href);
  if (!canUseJsonp(url)) return Promise.reject(new Error('This request cannot use JSONP.'));
  url.searchParams.set('callback', '__gisbuilderJsonp');
  const nonce = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.display = 'none';

    let settled = false;
    const finish = (error: Error | null, value?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      frame.remove();
      if (error) reject(error);
      else resolve(value);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as { nonce?: unknown; ok?: unknown; text?: unknown } | null;
      if (!data || data.nonce !== nonce) return;
      if (data.ok !== true || typeof data.text !== 'string') {
        finish(new Error('The server did not answer the JSONP request.'));
        return;
      }
      try {
        finish(null, JSON.parse(data.text) as unknown);
      } catch {
        finish(new Error('The JSONP answer is not JSON.'));
      }
    };
    const timer = setTimeout(() => finish(new Error('The JSONP request timed out.')), TIMEOUT_MS);

    window.addEventListener('message', onMessage);
    frame.srcdoc = frameDocument(url.href, nonce);
    document.body.append(frame);
  });
}
