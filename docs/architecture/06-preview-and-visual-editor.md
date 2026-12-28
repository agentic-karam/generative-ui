# 06 Preview and visual editor

The preview runs code that nobody reviewed. The agent wrote it from a prompt, or the owner pasted it into the code editor. The design rule is in the repository's standing rules: the preview is hostile, and text in generated files is data, never an instruction. This chapter describes the api's half of that: how files are served, what the injected bridge does, and how a visual edit reaches the source. The editor's half, the iframe element and the panel around it, belongs to `05-frontend.md`.

![Trust boundaries: the editor page is trusted and holds the session; the preview document is untrusted and holds only a token; they talk through postMessage; edits are applied on the server](images/preview-trust-boundaries.svg)

## The threat, concretely

If the generated app ran with the editor's origin, any script in it could call `/api/*` with the owner's session: read other apps, invite a collaborator, delete files. It could also read the editor's DOM. Nothing in the app needs any of that, so the design removes the ability and does not try to filter the code.

## Layer 1: the sandbox

The iframe is sandboxed with scripts allowed and `allow-same-origin` withheld. A document in such a frame gets an opaque origin: it matches no other origin, including the one it was loaded from. From inside it:

- `document.cookie` is unavailable, and its requests are cross-site to every host, so the `SameSite=Lax` session cookie is not sent with them;
- `localStorage`, `sessionStorage` and IndexedDB are unavailable;
- the parent's DOM cannot be reached, and the parent cannot reach in either.

The api is written on that assumption and says so where it matters:

```ts
// apps/api/src/services/preview-bridge.ts
/**
 * Runs inside the preview iframe. It is the only code that can touch the
 * owner's page, and it talks to the editor over postMessage alone: the iframe
 * is sandboxed without `allow-same-origin`, so the editor cannot reach in.
 */
```

Adding `allow-same-origin` back would be the single change that undoes this layer. With both `allow-scripts` and `allow-same-origin`, a framed document that shares its embedder's origin can remove its own sandbox.

## Layer 2: a token in the path, because there is no cookie

An opaque-origin frame carries no session, so the preview route cannot use one. Access rides in the URL:

```ts
// apps/api/src/services/preview.ts
export function mintPreviewToken(target: PreviewTarget): string {
  const expires = Math.floor(Date.now() / 1000) + TOKEN_TTL_SEC;
  const payload = `${target.appId}.${target.version ?? 'w'}.${expires}`;
  return `${payload}.${sign(payload)}`;
}
```

A token names one app, either its working tree (`w`) or one version number, and an expiry six hours out. The signature is an HMAC-SHA256 over those three fields with `PREVIEW_SECRET`. It is minted in two places, both behind `requireUser` and an authz check: the app shell route (`GET /api/orgs/:orgSlug/apps/:appSlug`) for the working tree, and `GET /api/apps/:appId/versions/:number/preview-token` for an old version.

Verification recomputes the signature, compares in constant time, then checks the expiry:

```ts
// apps/api/src/services/preview.ts
const expected = Buffer.from(sign(`${appId}.${version}.${expires}`));
const given = Buffer.from(signature);
if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
if (Number(expires) < Date.now() / 1000) return null;
```

The token is stateless: the route does no lookup to accept it. `config.ts` refuses to boot in production with the development secret.

**Why the path and not a query string.** The route is `/preview/:token/*`. An app's `index.html` refers to `styles.css` and `app.js` with relative URLs, and a relative URL resolves against the path, keeping the token prefix. A token in `?token=` would be dropped from every subresource request.

**What a token is not.** It is a bearer credential. Whoever has the URL can read that app's files until it expires, there is no revocation short of rotating the secret, and it is not bound to a user. Three headers limit how far it travels:

```ts
// apps/api/src/services/preview.ts
export const PREVIEW_HEADERS = {
  'content-security-policy': `sandbox allow-scripts allow-forms allow-modals; frame-ancestors ${config.WEB_ORIGIN}; connect-src 'none'; form-action 'none'; base-uri 'none'`,
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
};
```

`no-referrer` keeps the URL out of `Referer` headers, and `no-store` keeps responses out of caches.

## Layer 3: response headers

The same header set does the rest of the containment.

| Directive | Effect |
| --- | --- |
| `sandbox allow-scripts allow-forms allow-modals` | The document gets an opaque origin however it is opened, framed or in its own tab, so it never shares an origin with `/api/*` or sees the session cookie |
| `frame-ancestors <web origin>` | Only the editor may frame a preview. Another site cannot embed it |
| `connect-src 'none'` | No `fetch`, XHR, WebSocket or EventSource from the app, to anywhere |
| `form-action 'none'` | No form posts |
| `base-uri 'none'` | The app cannot re-point its relative URLs with `<base>` |
| `nosniff` | A file is executed only as the type its extension maps to |

`contentTypeFor` maps a short list of extensions (`html`, `css`, `js`, `mjs`, `json`, `svg`, `txt`, `md`) and serves everything else as `application/octet-stream`.

The policy matches what the agent is told to build: "Keep the app self-contained: no CDN scripts, no external fonts, no network calls" (`apps/api/src/agent/instructions.ts`). The instruction is advice to the model; the header is the enforcement, and it covers only part of the instruction, as the limits below say.

## Serving a file

```ts
// apps/api/src/routes/preview.ts
previewRoutes.get('/:token/*', async (c) => {
  const target = verifyPreviewToken(c.req.param('token'));
  if (!target) return c.text('This preview link has expired. Reload the editor.', 403);

  const prefix = `/preview/${c.req.param('token')}/`;
  const path = decodeURIComponent(c.req.path.slice(prefix.length)) || 'index.html';
  const content =
    target.version === null
      ? ((await files.readFile(target.appId, path))?.content ?? null)
      : await files.readVersionFile(target.appId, target.version, path);
```

The working tree and an old version are served by the same route; only the lookup differs (chapter [03](03-data-model.md#files-blobs-a-working-tree-and-version-manifests)). An app with no `index.html` gets a built-in placeholder page. Every `.html` response is instrumented.

## The bridge

The editor needs to know what the owner clicked, and to show an edit before it is saved. It cannot look into the frame, so the api appends a small script to every HTML page it serves:

```ts
// apps/api/src/services/preview.ts
/** Appends the editor bridge to a page. It goes last in `<body>` so it shifts no element's position. */
export function instrumentHtml(html: string, file: string): string {
  const tag = `<script data-zuesly-bridge>window.__ZUESLY__=${JSON.stringify({ parent: config.WEB_ORIGIN, file })};${PREVIEW_BRIDGE}</script>`;
  const at = html.lastIndexOf('</body>');
  return at === -1 ? html + tag : html.slice(0, at) + tag + html.slice(at);
}
```

The stored file is never changed. The bridge exists only in the response.

It speaks a small protocol over `postMessage`.

| Direction | `type` | Payload | Meaning |
| --- | --- | --- | --- |
| Preview → editor | `ready` | `file`, `title` | The page loaded |
| Preview → editor | `select` | `file`, `nodePath`, `tag`, `text`, `styles` | The owner clicked an element in select mode |
| Preview → editor | `console` | `level`, `text` | A console call or an uncaught error in the app |
| Editor → preview | `mode` | `mode` | Turn select mode on or off |
| Editor → preview | `apply` | `nodePath`, `styles`, `text` | Show this edit on the live DOM |
| Editor → preview | `deselect` | | Clear the selection |

Both directions pin the origin. Outgoing messages name the editor as the only allowed recipient, and incoming ones are dropped unless they come from it:

```js
// apps/api/src/services/preview-bridge.ts
function send(m){parent.postMessage(Object.assign({source:'zuesly-preview'},m),cfg.parent)}
// ...
window.addEventListener('message',function(e){if(e.origin!==cfg.parent)return;var m=e.data||{};
```

**An element is addressed by position.** The bridge walks from the clicked element up to `<body>` and records each child index:

```js
// apps/api/src/services/preview-bridge.ts
function pathOf(el){var p=[];while(el&&el!==document.body){var par=el.parentElement;if(!par)return null;p.unshift(Array.prototype.indexOf.call(par.children,el));el=par}return el?p:null}
```

`[0, 2, 1]` means: the first element child of `<body>`, its third element child, that one's second. No ids or attributes are added to the owner's markup. The selection outline is appended to `<html>`, not `<body>`, and the bridge script is the last child of `<body>`, so neither shifts an index.

**The bridge is not trusted either.** It runs in the same document as the app, so the app's own script can post messages that look exactly like the bridge's, or redefine what the bridge calls. The frame boundary is the security boundary; the bridge is a convenience on the untrusted side of it. The editor must treat every message as data: check that `event.source` is the preview frame's window, validate the shape, render `text` as text, and never follow a message into a privileged action without the owner's click. A message from an opaque-origin frame arrives with `event.origin` equal to the string `"null"`, which identifies nothing, so the window reference is the sender check that means something.

## A visual edit, end to end

1. The owner turns on select mode. The editor posts `mode`.
2. The owner clicks an element. The bridge posts `select` with the path, the tag, the text if the element has no element children, and a fixed list of computed styles.
3. The owner changes a colour or the text. The editor posts `apply`, and the bridge sets the inline style or text on the live DOM. This is a preview only; nothing is saved.
4. The owner saves. The editor sends the accumulated edits to the api with the session cookie:

```ts
// packages/contracts/src/dto.ts
export const visualEditSchema = z.object({
  file: filePathSchema,
  /** Child indexes from `<body>` down to the element. */
  nodePath: z.array(z.number().int().min(0)).max(64),
  styles: z.record(z.string().regex(/^[a-z-]+$/), z.string().max(200)).default({}),
  text: z.string().max(2000).optional(),
});
```

5. The api applies them to the **stored source**, not to anything the iframe sent back:

```ts
// apps/api/src/services/visual-edit.ts
/** Follows element-only child indexes, the same walk `Element.children` gives the bridge in the browser. */
function resolve(body: Node, nodePath: number[]): Node | null {
  let node: Node | undefined = body;
  for (const index of nodePath) {
    node = (node?.childNodes ?? []).filter(isElement)[index];
    if (!node) return null;
  }
  return node;
}
```

`parse5` parses the HTML with the same tree-construction rules a browser uses, so the element at a path in the source is the element at that path in the page as served. Styles are merged into the element's `style` attribute (an empty value removes a declaration), text replaces the content of an element that has no element children, and the document is serialised back.

6. The file is written, a `visual` version is snapshotted, and the response says how many edits were applied and how many were skipped. If none applied, the answer is `422 nothing_applied`.

### Why the server applies the edit

The alternative is to let the iframe serialise its DOM and send it back as the new file. That would save whatever the page's own scripts did at runtime (rendered list items, toggled classes, injected nodes) into the source, and it would let untrusted code write the owner's files. With server-side application, the iframe contributes only a list of small, schema-checked instructions, relayed by the trusted editor, and the source of truth never leaves Postgres.

## Limits

These are properties of the current code.

**Of the visual editor**

- **Only what is in the HTML source can be edited.** An element created by the app's script has no counterpart in the file. If its path does not resolve, the edit is skipped and counted.
- **A path can resolve to the wrong element.** Paths are positions in the live DOM. If a script inserted an element before the target's ancestors or siblings, the same indexes point at a different element in the source, and that one is edited. The code does not detect this.
- **Edits are inline styles.** Changing a button's colour sets `style` on that one element. The stylesheet rule that colours every button is untouched.
- **Saving reformats the file.** The file is parsed and re-serialised, so whitespace and markup details are normalised even where nothing was edited.
- **Bounds.** At most 100 edits per request, a path at most 64 levels deep, a style value at most 200 characters, text at most 2000. Style names are lower-case letters and dashes. Values are length-checked, not parsed as CSS.
- **Injection point.** The bridge is inserted before the last `</body>` found in the text. That is the real closing tag unless the string also appears after it, in a trailing comment for instance.

**Of the containment**

- **The CSP has no `script-src`, `img-src` or `default-src`.** `connect-src 'none'` stops `fetch` and XHR, but a generated page can still load a script or an image from another host. An image URL is enough to send data out, and the data available to the page includes its own URL, which contains the preview token.
- **The header's sandbox and the iframe's must agree.** The same three allowances are listed in the `sandbox` directive of the response and in the iframe's attribute in `preview-frame.tsx`. The effective set is the intersection, so widening one without the other changes nothing.
- **The preview shares a host with the api.** The standard defence is a separate registrable domain for user content, so that no cookie scope, service worker or site-keyed storage is ever shared. Chapter [07](07-scaling-to-10k-users.md#what-to-add-next) lists it.
- **Tokens last six hours and cannot be revoked individually.**
- **Anything the app can render, the owner sees.** A sandbox does not stop a page from drawing a convincing fake sign-in form. `form-action 'none'` and `connect-src 'none'` stop it from submitting one.
