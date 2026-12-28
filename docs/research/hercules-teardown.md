# Hercules editor: a technical teardown

Hercules (hercules.app) is a third-party AI app builder. Its editor is the visual reference for Zuesly's UI: chat on the left, a live preview on the right, and a sidebar of app sections. This document records what its public client shows about how it is built, so that Zuesly's own choices can be compared against a working product.

It describes the client only. Nothing here comes from Hercules's source or servers, and nothing was probed beyond using the product as a signed-in user.

## Method and limits

One signed-in browser session, on one account on the free plan, with one small app. Each capture went to a file:

| Capture | What was done | File |
| --- | --- | --- |
| Fingerprint | Read the editor page's DOM, CSS variables, globals, storage and layout rectangles | `fingerprint.json` |
| Tour | Clicked through nine sidebar sections, recording DOM and requests per step | `tour.json`, `tour-network.json` |
| Chat | Sent one message asking for a one-word reply, recording the stream | `chat-network.json`, `composer.json` |
| Reload | Reloaded the editor and recorded everything it requested | `reload-network.json`, `reload-doc.html` |
| Bridge | Listened to `postMessage` traffic between editor and preview | `postmessages.json` |
| Console | Collected console warnings and errors | `console.json` |

The evidence files live outside the repository and are not copied in. Every quoted value below has had tokens, JWTs, ids, emails and slugs replaced by placeholders such as `<id>` and `<jwt>`.

Limits that matter when reading the rest:

- Request URLs in the network captures are cut at 300 characters, and response headers were recorded only for a short allow-list (`content-type`, `cache-control`, `cf-cache-status`, `server`, `content-encoding`, `etag`, `age`, `vary`). Security headers such as a Content-Security-Policy are therefore not in the evidence, and this document makes no claim about them.
- Response bodies were kept for `fetch` and `xhr` responses only, and cut at 2,500 characters. Script sizes were not recorded.
- Time spent navigating between sections was not validly measured and is not reported. The only timing figures are from the one reload, as read from the browser at the time: TTFB 225 ms, DOMContentLoaded 391 ms, first contentful paint 496 ms, load 814 ms. They are not in the JSON files.
- An inference from a file name, a global or a URL shape is marked as an inference.

## The shape of it

![Observed topology of the Hercules editor: the editor page, the preview iframe on a second domain, and the hosts each one talks to](images/hercules-observed-topology.svg)

The editor is one page on `hercules.app`. It loads its code from `/assets/`, its data from `/api/v1/`, streams chat from `/api/chat-app`, and holds a WebSocket to `ws.hercules.app`. Telemetry goes to path prefixes on the same origin that relay to third parties. The generated app runs in an iframe on a different registrable domain, `<app>.hercules-dev.com`, and talks to the editor through `postMessage`. The generated app has its own backend on Convex.

## Framework and build

| Finding | Evidence |
| --- | --- |
| TanStack Start and TanStack Router | Globals `__TSR_ROUTER__` and `__TSS_START_OPTIONS__`; session storage key `tsr-scroll-restoration-v1_3`; route-shaped source paths such as `site/app/org/$orgSlug/(console)/route.tsx` (`fingerprint.json`) |
| Vite with Rolldown | An asset named `rolldown-runtime-<hash>.js`; hashed chunk names under `/assets/` (`fingerprint.json`, `reload-network.json`) |
| Server-rendered shell, streamed | `reload-doc.html` holds the sidebar and layout markup with React suspense boundary comments (`<!--$-->`) and a `data-hydrating` attribute |
| Deployed on Vercel, behind Cloudflare (inference) | Every asset URL carries `?dpl=dpl_<id>`, the shape of Vercel's deployment pinning; every response reports `server: cloudflare` with a `cf-cache-status` (`reload-network.json`). No Vercel header was captured, so the first half is an inference |
| No service worker | `serviceWorker: false` (`fingerprint.json`) |
| URL state in query parameters | Global `__NuqsAdapterContext` (the nuqs library); `threadId` and `file` live in the query string (`fingerprint.json`, `tour.json`) |
| zod on the client | Globals `__zod_globalConfig`, `__zod_globalRegistry` (`fingerprint.json`) |

Code is split aggressively. The reload requested several hundred separate JavaScript files from `/assets/`, almost all named `page-<hash>-<hash>.js`, all served `cache-control: public, max-age=31536000, immutable` and all a Cloudflare cache `HIT` (`reload-network.json`; the count comes from tallying entries whose path starts `/assets/` and ends `.js`). The server-rendered HTML lists the first wave of them as `<link rel="modulepreload">` tags, which is most of why the document is around 240 KB (`reload-doc.html`).

## Components and design tokens

The component layer follows the shadcn convention of a `data-slot` attribute on every primitive. Slots seen on the editor page include `sidebar-wrapper`, `sidebar-inset`, `sidebar-menu-button`, `resizable-panel-group`, `resizable-panel`, `resizable-handle`, `tooltip-trigger`, `dropdown-menu-trigger`, `dialog-trigger`, `collapsible`, `segmented-control`, `input-group` and `badge` (`fingerprint.json`). The primitives underneath are Base UI rather than Radix: triggers carry `data-base-ui-tooltip-trigger` and ids of the form `base-ui-<id>` (`composer.json`, `reload-doc.html`).

Layout, measured at a 1600 by 1000 viewport (`fingerprint.json`):

| Region | Measurement |
| --- | --- |
| Sidebar | 192 px wide, full height; `--sidebar-width: 192px`, `--sidebar-width-icon: 48px` when collapsed |
| Header | 44 px tall (`--header-height: calc(var(--spacing) * 11)`) |
| Chat panel | 557 px wide in this session, resizable |
| Main panel | 835 px wide, split vertically into the preview and a console strip |
| Sidebar menu button | 176 by 32 px, 14 px / 20 px medium text, fully rounded |
| Composer | 110 px tall box, 8 px radius, 1 px border, no shadow |

Panels are `react-resizable-panels`: the panel ids are `chat-panel`, `main-panel`, `iframe-panel` and `console-panel`, and the split is saved under a `react-resizable-panels:<id>:iframe-panel:console-panel` key in local storage. The sidebar animates with `--sidebar-duration: 260ms` and `--sidebar-ease: cubic-bezier(0.32, 0.72, 0, 1)`.

Type is Geist Variable for text and Geist Mono Variable for code, at a 16 px base, both self-hosted as `woff2` under `/assets/`.

Colour is defined in OKLCH custom properties, with a `.dark` override block and the theme chosen by a class on `<html>` set from an inline script before paint. A sample of the light theme (`fingerprint.json`):

```css
--radius: .625rem;
--background: oklch(99.38% .001 105.51);
--foreground: oklch(14.1% .005 285.823);
--primary: oklch(21% .006 285.885);
--muted-foreground: oklch(55.2% .016 285.938);
--border: oklch(92% .004 286.32);
--ring: oklch(76.53% .104 283.68);
--sidebar: oklch(98.26% .002 67.9);
--sidebar-accent: oklch(93.93% .006 59.72);
--theme-600: oklch(53.74% .23 275.41);
```

Three things are worth copying from the token set. Neutral surfaces are near-white with a very slight warm cast on the sidebar and a cool cast on borders, which separates chrome from content without a visible line. There is a single eleven-step accent ramp (`--theme-50` to `--theme-950`, an indigo) that focus rings and selection draw from. And states are named by role, each with text, background, hover, foreground and tint variants: `--danger-*`, `--success-*`, `--warning-*`, `--info-*`, plus `--severity-critical` to `--severity-low` that alias them.

## Sections of the editor

The sidebar lists the app's sections under group headings. The ones captured in the tour, with the route each maps to (`tour.json`):

| Section | Path under `/org/<org>/app/<app>` | Data it loaded on entry |
| --- | --- | --- |
| AI Editor | (index) | threads, chat tab groups, checkpoints, publish and domain status, the connector catalog, account |
| Visual Editor | `/visual-edit` | nothing new; the preview is reused |
| Users & Access | `/users` | auth users, SSO settings |
| Files & Media | `/files` | file list |
| Roadmap | `/initiative/<id>` | initiatives with nested milestones |
| Versions | `/versions` | checkpoints, branch, push status, a checkpoint diff |
| Codebase | `/code?file=<path>` | git status, file tree, file content, LSP symbols |
| Branding | `/branding` | custom instructions at three scopes, image files, two source files |
| Security | `/security` | audit runs, checks, findings |

The preview is a persistent host. Source paths `PreviewSlot`, `PreviewHost`, `AppPreview`, `DevSessionStatus`, `DesignModeOverlay` and `ConsolePanel` appear in every section's DOM, including sections that show no preview, which suggests the iframe is kept mounted and moved between slots rather than recreated on each navigation (inference from `tour.json`).

The Codebase section loads Monaco on demand: chunks named `MonacoEditor`, `editor.main`, `editor.api2`, `tsMode`, `ts.worker`, `editor.worker` and the `codicon` font arrive only when that section opens (`tour-network.json`). Versions loads a diff viewer and syntax highlighting themes the same way.

Versions are checkpoints over a git history: each has a `version` number, a `title` such as "Visual edits auto-saved", a `commitHash` and light and dark screenshot URLs (`chat-network.json`). The roadmap is a tree of initiatives and milestones, each with separate product and engineering descriptions, a status, and dependency edges between milestones.

## The composer

The message box is not a `<textarea>`. It is a TipTap editor on ProseMirror (`composer.json`):

```html
<div contenteditable="true" role="textbox" dir="auto" id="input-area-textarea"
     translate="no" class="tiptap ProseMirror outline-none" tabindex="0">
  <p data-placeholder="Type your message..." class="is-empty is-editor-empty">…</p>
</div>
```

A rich-text editor is there for more than text: the DOM has an `ElementTag` message component and a `CaptureToolsSelector`, so a selected preview element or a capture can sit inline in the message as a node. The wrapper caps its height at `min(16rem, 40svh)` and scrolls inside.

Below the editor is one row of controls: a capture-tools button, an attach menu, a mode selector reading "Build mode", a speech-input pair and a send button. A hidden `<input type="file" multiple>` backs attachments.

## Chat transport

The root element carries `data-chat-engine="ai-sdk"` (`fingerprint.json`), and the wire format agrees with it. Sending a message is one `POST /api/chat-app`, and the body sends only the new message, not the history (`chat-network.json`):

```json
{
  "id": "<thread id>",
  "message": {
    "id": "<message id>",
    "role": "user",
    "parts": [{ "type": "text", "text": "…", "providerMetadata": { "herculesClient": { "isMobile": false } } }],
    "metadata": { "additionalMessageData": { "currentPath": "/", "currentVersion": 2 }, "messageSource": "typed" }
  },
  "sessionId": "<dev session id>",
  "threadId": "<thread id>",
  "websiteId": "<app id>",
  "agentMode": "build",
  "devSettings": {},
  "wsConnectionId": "<connection id>"
}
```

Two details stand out. The message carries where the user was looking (`currentPath`, `currentVersion`), so the agent knows which preview route and which version the request is about. And it carries `wsConnectionId`, tying the HTTP request to the open WebSocket.

The response is `content-type: text/event-stream` with `cache-control: no-cache, no-transform`, and its frames are AI SDK UI message chunks. The whole stream for the one-word reply:

```text
data: {"type":"data-agent-phase","id":"agent-phase","data":{"phase":"streaming"}}
data: {"type":"start","messageId":"<id>"}
data: {"type":"message-metadata","messageMetadata":{"startedAt":1798434774191}}
data: {"type":"start-step"}
data: {"type":"text-start","id":"0"}
data: {"type":"message-metadata","messageMetadata":{"firstTokenAt":1798434775836}}
data: {"type":"text-delta","id":"0","delta":"p"}
data: {"type":"text-delta","id":"0","delta":"ong"}
data: {"type":"text-end","id":"0"}
data: {"type":"finish-step"}
data: {"type":"message-metadata","messageMetadata":{"usage":{"input":4,"output":4,"cacheRead":79817,"cacheWrite":11495,"total":91320}}}
data: {"type":"finish","finishReason":"stop","messageMetadata":{"finishedAt":1798434776107,"totalUsage":{…},"cost":"-0.2573704","totalCredits":"-0.2573704","steps":1,"model":"amazon-bedrock/claude-sonnet-5-6-high","resolvedTier":"lite","runtime":"temporal"}}
data: [DONE]
```

What this shows:

- A custom data part, `data-agent-phase`, drives the "what is the agent doing" indicator. It is sent with a fixed `id`, so each later phase replaces the previous one instead of appending, and it is sent before `start`.
- Message metadata is sent in increments: `startedAt` first, `firstTokenAt` when text begins, per-step `usage` after the step, and totals on `finish`. The client can show time-to-first-token and cost without another request.
- The `finish` metadata names the model route, a tier and a `runtime` of `temporal`. That last value suggests generation runs in a durable workflow rather than in the request handler (inference).
- Reasoning deltas did not appear in this stream, because the reply needed none. Stored messages do contain `reasoning` parts and typed tool parts (`tool-spawn_agent`, `tool-await_agents`) with `state: "output-available"`, so the reasoning and tool chunk families are in use.

Stored history comes from `GET /api/v1/website/<id>/thread/<id>/messages?limit=10` as UI messages. The stored shape extends the SDK's: `step-start` parts carry `spanId`, `startAt`, `endAt`, `firstTokenAt` and per-step `usage`, and tool parts carry `spanId` and timing as well.

### Resume and queueing

Threads carry an `activeStreamId`, null when nothing is generating, both in the thread list and in a small endpoint the client polls:

```text
GET /api/v1/website/<id>/thread/<id>/queued-messages
{"queuedMessages":[],"activeStreamId":"<id>","parked":false}
```

During the reply `activeStreamId` held an id; after it, `null` (`chat-network.json`). The endpoint was requested about every ten seconds for the whole tour, in every section (`tour-network.json`). Its name and the `queuedMessages` array say a message sent while the agent is busy is queued server-side rather than refused.

A resume request of the form `GET /api/chat-app/agent/<id>/stream` is in the session's notes but in none of the captured files: the one reload happened while the thread was idle, so nothing was there to resume. Treat it as unverified.

### The WebSocket

The editor opens `wss://ws.hercules.app/?connectionId=<id>` and speaks JSON-RPC 2.0 over it (`reload-network.json`). The token is fetched from `POST /api/v1/websocket/get-token` and sent in the first frame, not in the URL:

```text
→ {"jsonrpc":"2.0","method":"auth","params":{"token":"<jwt>"}}
← {"jsonrpc":"2.0","method":"connectionStatus","params":{"status":"connected","authInFirstMessage":true,"authExpiresInMs":899034,…}}
→ {"jsonrpc":"2.0","method":"live.subscribe","params":{"ticket":"<jwt>"}}
← {"jsonrpc":"2.0","id":2,"result":{"topics":[{"topic":"org:<id>","seq":2},{"topic":"website:<id>","seq":3},{"topic":"user:<id>","seq":0}],"expiresAt":…}}
```

Subscriptions are authorised by a separate short-lived ticket from `POST /api/v1/live/tickets`, which names the topics granted and any denied. Each topic comes back with a sequence number, the usual basis for detecting missed events after a reconnect. Auth lasts about fifteen minutes (`authExpiresInMs`).

## The preview

The generated app is a TanStack Start project (`templateKind: "tanstack-start"`) running on a Vite dev server on a per-app subdomain of `hercules-dev.com`. The preview loads unbundled dev modules: `/@vite/client`, `/@react-refresh`, files under `/node_modules/.vite/deps/`, and an HMR WebSocket (`reload-network.json`). The app's backend is Convex: the iframe opens a sync WebSocket to a `convex.cloud` deployment, and the app's file tree has a `convex/` directory (`chat-network.json`).

The iframe element (`fingerprint.json`):

```html
<iframe title="App Preview"
  src="https://<app>.hercules-dev.com/.hercules/preview-auth/callback?token=<jwt>"
  sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-orientation-lock
           allow-pointer-lock allow-presentation allow-popups-to-escape-sandbox allow-popups
           allow-downloads allow-storage-access-by-user-activation"
  allow="accelerometer; autoplay; camera; encrypted-media; fullscreen; geolocation; gyroscope;
         microphone; midi; clipboard-read; clipboard-write; payment; usb; vr; xr-spatial-tracking;
         screen-wake-lock; magnetometer; ambient-light-sensor; battery; gamepad;
         picture-in-picture; display-capture; bluetooth;">
```

Access is a handoff: the editor mints a JWT, puts it in the query of an auth callback on the preview domain, and the document that ends up loaded is the preview's root. A `dev-preview-handoffs` local storage entry maps the preview host to an expiry time, and `iframe-sessions-<id>` stores the dev URL and session id.

The isolation comes from the separate domain, not from the sandbox. With both `allow-scripts` and `allow-same-origin` the frame keeps its real origin, which it needs for its own cookies, storage and WebSockets, and the editor's cookies on `hercules.app` are out of reach because the site differs.

Three scripts are injected into the app by the dev server: `__hercules_iframe_rpc.js`, `__hercules_visual_editor.js` and `__hercules_error_handler.js`. They are the preview's half of a `postMessage` bridge (`postmessages.json`):

```text
editor → preview   {"jsonrpc":"2.0","id":2,"method":"ping"}
preview → editor   {"jsonrpc":"2.0","id":2,"result":{"success":true,"timestamp":…}}
preview → editor   {"source":"hercules-visual-editor","type":"ready","data":{"active":false,"version":"1.1.0"}}
preview → editor   {"type":"console","level":"debug","message":"[vite] connecting...",…}
preview → editor   {"jsonrpc":"2.0","method":"console","params":{"level":"debug","message":"[vite] connecting...",…}}
preview → editor   {"type":"url-change","url":"/","pathname":"/",…,"reason":"initial"}
preview → editor   {"jsonrpc":"2.0","method":"navigation.urlChange","params":{"url":"/","pathname":"/",…}}
```

The bridge carries three things: liveness (`ping`), the app's console output for the editor's console panel, and the app's current route so the editor's address bar and the `currentPath` in chat messages follow it. Two protocols run side by side: a bare `{type: …}` shape and JSON-RPC 2.0. Every console line and every URL change is sent once in each. The visual editor announces itself on a third shape, tagged with a `source` field and a version.

The dev machine is controlled through `POST /api/v1/website/dev/*`: `start_session`, `session_status` (which reports `repoCloned`, `depsInstalled`, `serverRunning` and the current commit), `record_activity`, `list_files`, `get_file`, `stat-files`, `git-status` and `lsp/symbols`.

## Telemetry

Telemetry is routed through first-party paths, which keeps it working under content blockers that match on third-party hosts (`reload-network.json`, `tour-network.json`):

| Path | Vendor | Evidence |
| --- | --- | --- |
| `/relay-ImXi/` | PostHog: events (`/e/`, `/i/v0/e/`), feature flags (`/flags/`), session recording (`/s/`) | Globals `posthog`, `__PosthogExtensions__`; a `posthog-recorder` chunk |
| `/relay-dd/api/v2/rum` | Datadog RUM | `ddsource=browser` in the query; global `DD_RUM`; `data-rum-region` attributes |
| `/relay-gt/` | Google Tag Manager and Google Analytics | `gtm.js` loaded through the relay; global `dataLayer` |
| `/snty` | Sentry, through a tunnel | Globals `__SENTRY__`, `SENTRY_RELEASE`; `data-sentry-component` attributes |

Not everything is relayed. Google Ads conversion and remarketing requests go straight to `googleads.g.doubleclick.net`, `www.googleadservices.com` and `www.google.com` from the signed-in editor. Consent is handled by a first-party endpoint, `/api/consent/init`, with globals prefixed `__c15t`. Cloudflare's challenge script posts from the page as well.

Each section change in the tour produced between 18 and 34 telemetry requests (`tour.json`, field `telemetry`).

## Local storage

Keys seen on the editor origin, with ids replaced (`fingerprint.json`):

| Key | Holds |
| --- | --- |
| `react-resizable-panels:<id>:iframe-panel:console-panel` | Panel split percentages |
| `iframe-sessions-<app id>` | Dev URL, session id and timestamp for the preview |
| `dev-preview-handoffs` | Preview host mapped to a handoff expiry |
| `hercules-open-chat-tabs-<app id>` | Thread ids open as chat tabs |
| `hercules-chat-thread-last-seen` | Thread id mapped to a last-seen time, for unread state |
| `freePlanRanFast` | A plan-related flag |
| `ph_dec_2025_pricing_variant_synced` | Pricing experiment variant and the user it was synced for |
| `__Host-hercules-consent-sid` | Consent record id |
| PostHog and Google keys | Device and session ids |

The chat is tabbed: several threads can be open at once, and which ones are open is client state per app.

## What Zuesly borrowed, and what it does differently

Zuesly took the product shape and the wire protocol, and made different choices where the capture showed a cost. Statements about Zuesly below are about `apps/api` and `packages/contracts`; the web app is still being written and has its own document.

### Borrowed

- **The layout.** Chat beside a live preview, with a sidebar of sections over one app: preview, visual editor, versions, files, roadmap, access and a code viewer.
- **AI SDK UI message streams over SSE.** Zuesly's `POST /api/chat` answers with the same chunk family, served with the SDK's `UI_MESSAGE_STREAM_HEADERS` and ended with `data: [DONE]` (`apps/api/src/http/sse.ts`).
- **Send one message, not the history.** Zuesly's `chatRequestSchema` takes `id`, `trigger`, `message` and `messageId`; the server loads the rest of the thread and validates it (`packages/contracts/src/dto.ts`, `apps/api/src/services/chat.ts`).
- **A phase data part.** Zuesly's `data-agent-phase` uses the same name and idea, with phases `queued`, `thinking`, `streaming`, `tooling`, `saving`, `done` (`packages/contracts/src/messages.ts`).
- **Timing and usage as message metadata.** Zuesly sends `startedAt` on `start`, `firstTokenAt` at the first token and token counts on `finish` (`apps/api/src/agent/run-agent.ts`).
- **A thread knows its live run.** Hercules's `activeStreamId` is Zuesly's `threads.active_run_id` (`apps/api/src/db/schema.ts`).
- **Generation outlives the request.** Hercules reports a workflow runtime; Zuesly detaches the producer from the HTTP response and writes chunks to a Redis Stream that any request can tail (`apps/api/src/services/run-log.ts`).
- **A build and plan mode switch,** sent with each message as `mode`.
- **An injected preview bridge** reporting readiness, console output and element selection over `postMessage` (`apps/api/src/services/preview-bridge.ts`).
- **Numbered versions with a kind and a label,** and a roadmap the agent writes to through a tool.

### Different

| Topic | Hercules, as observed | Zuesly |
| --- | --- | --- |
| Phase part | Sent with a fixed `id`, so it is a reconciled part of the message | Sent `transient: true`, so it reaches the client's data callback and is never stored; the API test asserts no `data-agent-phase` part is persisted |
| Stream metadata | Includes cost, credits, model route, tier and runtime | Limited to run id, model label, timestamps, finish reason, step count and token counts (`messageMetadataSchema`) |
| Knowing whether a run is live | A `queued-messages` endpoint polled about every ten seconds, alongside a WebSocket | One `GET /api/chat/:threadId/stream` on mount: `204` when idle, otherwise a replay of the run from its first chunk followed by live chunks |
| A second message during a run | Queued server-side | Refused with `409 run_in_progress` by a per-thread lock; there is no queue |
| Realtime channel | JSON-RPC WebSocket with topic subscriptions | None. The stream itself carries file changes, preview refreshes and the new version as data parts |
| Preview access | JWT in the query string of a callback URL | HMAC-signed, expiring token as a path segment (`/preview/<token>/…`), so relative URLs inside the app keep working without cookies |
| Preview isolation | Separate registrable domain; sandbox keeps `allow-same-origin` | Designed for a sandbox without `allow-same-origin`, which gives the app an opaque origin with no cookies or storage. In development the preview is served from the API's origin on another port, so a separate preview domain is still to do |
| Preview network | The app has a real backend | Preview responses carry `connect-src 'none'; form-action 'none'; base-uri 'none'` |
| Bridge protocol | Two shapes in parallel, each event sent twice | One shape, `{source: 'zuesly-preview', type, …}`, posted to a fixed parent origin; inbound messages are dropped unless `event.origin` is that origin |
| Visual edits | Not captured beyond the checkpoint it creates | Applied on the server to the HTML source with parse5, addressing the element by its child-index path from `<body>` |
| What an app is | A TanStack Start project on a dev machine with a Convex backend | Static HTML, CSS and JavaScript files stored as content-addressed blobs; no build step and no backend |
| Versions | Checkpoints over git commits, with screenshots | A manifest of path to blob hash per version; restoring writes a new version |
| Roadmap | Initiatives containing milestones with dependencies | A flat list of items with a status and a source of `agent` or `owner` |
| Run history | Not exposed in the client | Every chunk of a run is copied to Postgres when it ends and can be read back for a stream inspector (`GET /api/threads/:id/runs/:runId/chunks`) |
| Telemetry | Four vendors plus ad tags | None in the API |

Two of these are places where Hercules is ahead and Zuesly should not pretend otherwise. A preview on its own domain is stronger isolation than a sandbox attribute on a same-site origin. And a workflow runtime with a message queue handles a long run and an impatient user better than a ten-minute lock that refuses the second message.
