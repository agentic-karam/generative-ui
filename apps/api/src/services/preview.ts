import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.ts';
import { PREVIEW_BRIDGE } from './preview-bridge.ts';

const TOKEN_TTL_SEC = 60 * 60 * 6;

export type PreviewTarget = { appId: string; version: number | null };

function sign(payload: string): string {
  return createHmac('sha256', config.PREVIEW_SECRET).update(payload).digest('base64url');
}

/**
 * The preview iframe is sandboxed onto an opaque origin, so it carries no
 * session cookie. Access rides in the URL instead: a signed, expiring token
 * naming one app (and optionally one version), minted only after an authz check.
 */
export function mintPreviewToken(target: PreviewTarget): string {
  const expires = Math.floor(Date.now() / 1000) + TOKEN_TTL_SEC;
  const payload = `${target.appId}.${target.version ?? 'w'}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyPreviewToken(token: string): PreviewTarget | null {
  const [appId, version, expires, signature] = token.split('.');
  if (!appId || !version || !expires || !signature) return null;
  const expected = Buffer.from(sign(`${appId}.${version}.${expires}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (Number(expires) < Date.now() / 1000) return null;
  return { appId, version: version === 'w' ? null : Number(version) };
}

const CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  txt: 'text/plain; charset=utf-8',
  md: 'text/plain; charset=utf-8',
};

export function contentTypeFor(path: string): string {
  return CONTENT_TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

/** Appends the editor bridge to a page. It goes last in `<body>` so it shifts no element's position. */
export function instrumentHtml(html: string, file: string): string {
  const tag = `<script data-zuesly-bridge>window.__ZUESLY__=${JSON.stringify({ parent: config.WEB_ORIGIN, file })};${PREVIEW_BRIDGE}</script>`;
  const at = html.lastIndexOf('</body>');
  return at === -1 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}

/** The `sandbox` directive keeps a preview opened in its own tab on an opaque origin, away from the session cookie. */
export const PREVIEW_HEADERS = {
  'content-security-policy': `sandbox allow-scripts allow-forms allow-modals; frame-ancestors ${config.WEB_ORIGIN}; connect-src 'none'; form-action 'none'; base-uri 'none'`,
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
};

export const EMPTY_PREVIEW = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0d;color:#fff;font:16px system-ui,sans-serif;text-align:center}
h1{margin:0 0 8px;font-size:28px;letter-spacing:-.02em}p{margin:0;color:#a1a1aa}
</style></head><body><main><h1>Welcome to your blank app</h1><p>Start chatting to build it</p></main></body></html>`;
