# Top 20 issues in Hercules's editor worth fixing

A ranked list of problems visible from the client of hercules.app's editor, written as a review an outside engineer could hand to the team. The companion document, [hercules-teardown.md](hercules-teardown.md), describes how the editor is built; this one is about what to change.

## Method and caveats

Everything here comes from one signed-in browser session: a single account on the free plan, one small app, a click through nine editor sections, one chat message asking for a one-word reply, and one reload. Only the client was observed. No server, source or second account was involved.

That makes these an outsider's findings, with the limits that implies:

- **Some of these are probably deliberate.** A team that relays telemetry through its own origin, splits code this finely and runs generation in a workflow engine has made decisions on purpose. Where a finding may be a trade-off rather than a defect, it says so.
- **One session is one sample.** A duplicate request seen once may be an artefact of a feature flag, an experiment arm or a cold cache. Confidence is stated per item.
- **The capture has blind spots.** Request URLs were cut at 300 characters. Response headers were recorded only for a short allow-list that excludes security headers. Script sizes were not recorded. Claims that would need any of those are left out.
- **No navigation timings.** Time between sections was not validly measured. The only timing figures are from the one reload: TTFB 225 ms, DOMContentLoaded 391 ms, first contentful paint 496 ms, load 814 ms. By those numbers the editor loads quickly; the items below about load are about waste and cost, not about a slow page.

Each item names the evidence file it rests on. The files are outside the repository. Counts are that session's, and can be reproduced by tallying the named file. Tokens, ids, emails and slugs are replaced with placeholders.

Severity is the cost to users or the business if left alone: Critical, High, Medium or Low. Nothing found from the client rates Critical. Confidence is how sure the observation and its reading are.

## Summary

| # | Issue | Severity | Confidence |
| --- | --- | --- | --- |
| 1 | Signed-in editor URLs are sent to an advertising network | High | High |
| 2 | A one-word reply costs about a quarter of a credit | High | High on the numbers, medium on the cause |
| 3 | Nearly every API call on load is made twice or more | High | High |
| 4 | A 237 KB connector catalog is fetched on every editor entry | High | High |
| 5 | The preview iframe delegates camera, microphone, payment and more to generated code | Medium | Medium |
| 6 | A JWT rides in the preview iframe's URL | Medium | High on the observation, medium on the risk |
| 7 | Billing and infrastructure internals reach the client | Medium | High |
| 8 | Stored messages return raw reasoning and tool plumbing | Medium | Medium |
| 9 | Message history is fetched twice on load | Medium | High |
| 10 | A finished reply triggers a refetch of what the stream just delivered | Medium | High |
| 11 | A queue endpoint is polled every ten seconds beside an open WebSocket | Medium | High |
| 12 | Telemetry volume is high, and it includes session recording | Medium | High on volume, low on what is recorded |
| 13 | The editor requests several hundred JavaScript files on load | Medium | Medium |
| 14 | The server-rendered HTML has the frame but not the conversation | Medium | High |
| 15 | Icon buttons without names, no `h1`, no live region for the transcript | Medium | Medium |
| 16 | The preview sandbox allows nearly everything | Low | Medium |
| 17 | A `?file=` parameter leaks from Codebase into other sections | Low | High |
| 18 | Two analytics scripts 404 and are refused on every load | Low | High |
| 19 | The preview bridge sends every event twice | Low | High |
| 20 | Source file paths and component names ship in production HTML | Low | High |

## The issues

### 1. Signed-in editor URLs are sent to an advertising network

**Observed.** The editor page loads Google Ads conversion and remarketing scripts. One of them is requested with the full editor URL in its `url` parameter, including the organisation slug, the app slug and the `threadId`, and with the login redirect URL as `ref` (`fingerprint.json`, `scripts`):

```text
https://googleads.g.doubleclick.net/pagead/viewthroughconversion/<id>/?…
  &url=https://hercules.app/org/<org>/app/<app>?threadId=<id>
  &ref=https://hercules.app/login?redirect=/org/<org>/app/<app>?threadId=<id>
  &tiba=<app title> | Hercules …
```

These are not one-off. During the nine-section tour, requests went directly to `googleads.g.doubleclick.net`, `www.googleadservices.com`, `www.google.com` and a country Google domain on every section change, well over a hundred in total (`tour-network.json`, entries of type `telemetry` grouped by host). The page title is sent too, and it contains the app's name.

**Why it matters.** Organisation names and app names are customer data: a slug can name a company and an unreleased product. Sending them to an ad network from inside the authenticated product is a privacy and contractual exposure that grows with each business customer, and it is the kind of thing a security questionnaire asks about. Combined with item 17, a source file path can ride along as well.

**Suggested fix.** Load ad and remarketing tags on marketing pages only. If conversion tracking must fire after sign-up, fire it once on a dedicated post-sign-up route with a fixed, scrubbed URL. Set `Referrer-Policy: strict-origin` on the app so no path leaves the origin.

**Severity** High. **Confidence** High that the requests happen and carry the URL; the full `url` parameter is visible only in `fingerprint.json` because the network captures truncate URLs.

### 2. A one-word reply costs about a quarter of a credit

**Observed.** The message "Reply with exactly the word: pong. Do not use tools or change files." produced four output tokens. The stream's final metadata (`chat-network.json`):

```json
{"totalUsage":{"input":4,"output":4,"cacheRead":79817,"cacheWrite":11495,"total":91320},
 "cost":"-0.2573704","totalCredits":"-0.2573704","steps":1}
```

About 80,000 tokens were read from the prompt cache and about 11,500 more were written to it. The account endpoint in the same capture shows a free plan grant of 50 credits a month.

**Why it matters.** The fixed prompt, not the work, sets the price floor. At this rate a free account gets on the order of two hundred trivial turns a month before it does anything useful, and a user who asks a quick question pays the same as one who asks for a feature. The stored history shows the same roughly 80,000-token cached prefix on earlier steps, so this is the standing size of the system prompt and tool definitions, not a one-off.

**Suggested fix.** Shrink what every turn carries: load tool definitions and skill text on demand instead of up front, and move reference material behind a search tool. Route short conversational turns to a lighter prompt profile. Look at why 11,500 tokens were written to the cache on a turn that added one sentence; if the conversation tail is rewritten each turn, a cache breakpoint placed after the stable history would turn most of that into a read.

**Severity** High. **Confidence** High on the numbers. Medium on the cause: the prompt's contents are not visible from the client, and the price may be an accepted cost of agent quality.

### 3. Nearly every API call on load is made twice or more

**Observed.** On the reload, the editor made 77 `fetch` calls to its own API. Grouped by method and URL, almost every one appears at least twice (`reload-network.json`):

| Endpoint under `/api/v1` | Times |
| --- | --- |
| `auth/organization/get-full-organization` | 4, plus 2 more with `?organizationId=` |
| `website/<id>/checkpoints`, `…?branch=main`, `…?thread_id=…&limit=200` | 3 each, 9 in total |
| `website/<id>/thread/<id>/queued-messages` | 3 |
| `website/<id>`, `account`, `website?limit=40`, `website/<id>/thread?…`, `…/messages?limit=10`, `…/initiatives`, `…/convex`, `…/branch`, `…/subdomain`, `…/custom-domain`, `…/published-status`, `…/security-pause`, `…/chat-tab-groups`, `billing/bonuses`, `billing/cloud-credits/balance`, `app-skill/<id>`, `domain/purchased`, `flags/pricing-variant`, `website/dev/session_status` | 2 each |

The second call of each pair lands roughly a second after the first. The earlier note that some calls repeat five to eight times is not borne out by this capture: the most for one exact URL is four.

**Why it matters.** Every response is `cf-cache-status: DYNAMIC`, so each duplicate is a real origin request. Half the API load of opening the editor is waste, and the same pattern likely holds for every user on every load. Duplicates also widen the window for two responses to disagree and flicker the UI.

**Suggested fix.** The one-second gap and the clean doubling look like a query cache that is populated during server rendering or route loading and then not reused after hydration, or loaders and components fetching the same resource under different cache keys. Dehydrate the loader's query cache into the page, give each resource one query key shared by loader and component, and set a `staleTime` above zero so mounting does not refetch. The three checkpoint variants and the two organisation variants should be one request each, filtered on the client.

**Severity** High. **Confidence** High.

### 4. A 237 KB connector catalog is fetched on every editor entry

**Observed.** `GET /api/v1/mcp-client/catalog` returns 237,866 bytes of JSON: a list of every available connector with name, descriptions, developer, icon URL, categories and per-user install state (`reload-network.json`). It was fetched on the reload and again when the tour returned to the AI Editor section in the same session (`tour.json`, last step). It is `DYNAMIC`, uncached.

**Why it matters.** It is the largest API response on load by a wide margin, about four times the message history, and almost none of it is shown: the composer needs to know which connectors are installed, not the description of every one that exists. It is paid on each entry to the editor, on mobile connections too.

**Suggested fix.** Split it. Serve the static catalog from a versioned, CDN-cached URL and fetch it when the connector picker opens. Serve the user's installed connectors from a small endpoint the composer can load up front.

**Severity** High. **Confidence** High.

### 5. The preview iframe delegates camera, microphone, payment and more to generated code

**Observed.** The preview iframe's `allow` attribute (`fingerprint.json`):

```text
accelerometer; autoplay; camera; encrypted-media; fullscreen; geolocation; gyroscope;
microphone; midi; clipboard-read; clipboard-write; payment; usb; vr; xr-spatial-tracking;
screen-wake-lock; magnetometer; ambient-light-sensor; battery; gamepad; picture-in-picture;
display-capture; bluetooth;
```

The console reports four of these as not recognised by the browser (`vr`, `ambient-light-sensor`, `battery`, `bluetooth`) and warns that `allow` overrides `allowfullscreen` (`console.json`).

**Why it matters.** The frame runs code written by a model from a prompt, including whatever a dependency or a pasted snippet brings with it. Delegating `camera`, `microphone`, `geolocation`, `display-capture`, `clipboard-read`, `payment` and `usb` means that code can request those capabilities, and the browser's prompt will present the request under the editor's name. A user who once allowed the microphone for the editor's own speech input may have little to distinguish a later request from the app. The unrecognised tokens are harmless, but they show the list was copied wholesale.

**Suggested fix.** Delegate nothing by default beyond `fullscreen`, `clipboard-write` and `autoplay`. Add a feature when the generated app's code uses the matching API, and show the owner that the app is asking. Remove the four unrecognised tokens and the redundant `allowfullscreen`.

**Severity** Medium. **Confidence** Medium: the attribute is certain; how each browser attributes the resulting prompt was not tested. This may be deliberate, so that any generated app works in preview as it would when published.

### 6. A JWT rides in the preview iframe's URL

**Observed.** The iframe's `src` is `https://<app>.hercules-dev.com/.hercules/preview-auth/callback?token=<jwt>` (`fingerprint.json`). The document that ends up loaded is the preview's root, so the callback exchanges the token and redirects.

**Why it matters.** A token in a URL lands in places a header or a POST body does not: the `src` attribute, readable by every script on the editor page, including the tag manager and the ad tags of item 1; proxy and CDN access logs; and browser history for the frame. If the token is single-use and expires in seconds, the exposure is small. From the client it is not possible to tell.

**Suggested fix.** Hand the token over without a URL. Load the callback page bare, then `postMessage` the token to it from the editor and let it set its cookie; or have the callback accept a form POST. If the query string stays, make the token single-use with a lifetime of seconds, and replace the iframe's `src` attribute after load.

**Severity** Medium. **Confidence** High on the observation, medium on the risk.

A related candidate did not hold up. The editor's own WebSocket does not put its token in the URL: it connects with only a `connectionId` and sends the JWT in the first frame, and the server confirms `authInFirstMessage: true` (`reload-network.json`). That is the right design. The only socket with a `token` in its query is the preview's Vite hot-reload connection, which is Vite's own short token.

### 7. Billing and infrastructure internals reach the client

**Observed.** Three places (`chat-network.json`):

- The chat stream's `finish` metadata carries `"model":"amazon-bedrock/claude-sonnet-5-6-high"`, `"resolvedTier":"lite"`, `"runtime":"temporal"` and a raw `cost`.
- `GET /api/v1/account` returns payment-provider identifiers for the customer, subscription, product, price, invoice and billing-portal configuration, plus price metadata keys such as `plan_rank` and `product_group`.
- `GET /api/v1/website/<id>` returns a storage bucket name, storage keys and a backend project id; `dev/list_files` returns the absolute path of the app inside its sandbox.

**Why it matters.** None of these is a secret that grants access. Together they are a map: which cloud and model route serves which tier, what orchestrates generation, how plans are modelled. That helps a competitor and helps an attacker choose where to look. It is also a compatibility burden, since anything a client can read becomes something a client may depend on. The model route in particular reveals when a "lite" tier is given a different model, which is a support conversation waiting to happen.

**Suggested fix.** Send the client what it renders. For the stream: credits charged and a display name for the model. For the account: plan name, credits and renewal date. Keep provider ids, routes, tiers and runtime names in server logs and traces keyed by the message id.

**Severity** Medium. **Confidence** High.

### 8. Stored messages return raw reasoning and tool plumbing

**Observed.** `GET …/messages?limit=10` returns assistant messages whose parts include the model's reasoning text verbatim. In the captured thread that reasoning describes what "the system prompt requires" the agent to do for a class of question. Tool parts name internal tools and sub-agent types, and carry provider tool-call ids, span ids and per-step token usage (`chat-network.json`).

**Why it matters.** Reasoning is where a model restates its instructions, so shipping it unfiltered publishes pieces of the system prompt one conversation at a time. The UI shows reasoning collapsed under "Thought", which is a fair product choice, but the API hands over more than the UI displays. Span ids and provider call ids are tracing data with no use in a browser.

**Suggested fix.** Decide what a user may see of reasoning and enforce it on the server: a summary, or reasoning with instruction-like passages removed. Strip tracing fields from the API response, or expose them only to an internal debug role.

**Severity** Medium. **Confidence** Medium: one thread, and the response body in the capture is cut after the first few parts.

### 9. Message history is fetched twice on load

**Observed.** `GET …/thread/<id>/messages?limit=10` returned 54,440 bytes and was requested twice on the reload, about a second apart (`reload-network.json`). The thread held one short exchange with a sub-agent call.

**Why it matters.** This is item 3 applied to the heaviest per-thread payload, called out separately because it scales with conversation length. A thread of real work will be many times this size, twice.

**Suggested fix.** The fix for item 3 covers it. Beyond that, 54 KB for one exchange suggests tool outputs are stored and returned in full; return a truncated output with a link to the rest, and page by message rather than relying on `limit=10` to bound size.

**Severity** Medium. **Confidence** High.

### 10. A finished reply triggers a refetch of what the stream just delivered

**Observed.** Within about three seconds of the stream's `finish`, the client requested the app record, the queue endpoint, the thread list, the full message history again (54 KB), the roadmap, the file tree, a file stat, three checkpoint lists and the account (`chat-network.json`). The reply had changed no files and used no tools.

**Why it matters.** The stream is already a complete, typed account of what happened: the message, its metadata, and custom data parts for anything else. Refetching the history discards that and pays for it again, on every turn, and it is a common source of the transcript flashing as server state replaces streamed state. Refetching files and checkpoints after a turn that touched neither is pure load.

**Suggested fix.** Treat the stream as the source of truth for the turn. Invalidate a query only when the stream carries a part that says its data changed: a file-change part invalidates the file tree, a checkpoint part invalidates versions, the `finish` metadata updates the credit balance in place.

**Severity** Medium. **Confidence** High.

### 11. A queue endpoint is polled every ten seconds beside an open WebSocket

**Observed.** `GET …/thread/<id>/queued-messages` was requested ten times in the 96-second tour, at intervals of almost exactly ten seconds, in every section including ones with no chat on screen (`tour-network.json`). Each response was the same 58 bytes: `{"queuedMessages":[],"activeStreamId":null,"parked":false}`. Throughout, the editor held a WebSocket subscribed to `org`, `website` and `user` topics with sequence numbers (`reload-network.json`).

**Why it matters.** Every open editor tab makes six origin requests a minute forever to learn that nothing changed, and learns of a change up to ten seconds late. The push channel that would make this instant and free is already connected and authorised for the right topics.

**Suggested fix.** Publish queue and active-stream changes on the `website` topic and drop the interval. Keep one fetch on mount and one on WebSocket reconnect, using the topic sequence number to detect a gap. If polling stays as a fallback, pause it when the tab is hidden and when the socket is healthy.

**Severity** Medium. **Confidence** High.

### 12. Telemetry volume is high, and it includes session recording

**Observed.** Each section change produced between 18 and 34 telemetry requests (`tour.json`, field `telemetry`). Four vendors run through first-party relay paths (PostHog, Datadog RUM, Google tags, Sentry) alongside the direct ad requests of item 1. The PostHog relay receives posts on its session-recording path throughout, and a `posthog-recorder` script is loaded on the reload (`reload-network.json`, `tour-network.json`).

**Why it matters.** Volume first: the requests compete with the product's own for the connection and the main thread, and three tools overlap in what they measure. Then content: the editor displays source code, chat transcripts and, in Users & Access, the email addresses of the app's end users. A session recorder captures the DOM unless told otherwise. Relaying through the first-party origin also means a user's content blocker, which is a statement of preference, is bypassed.

**Suggested fix.** Pick one tool per job: one for errors, one for product analytics, one for performance. Batch to one flush per navigation. For recording, mask the preview, the code editor, the transcript and any table of people by default, sample rather than record everyone, and honour the consent state the page already tracks.

**Severity** Medium. **Confidence** High on the volume and the presence of recording. Low on what is recorded: masking rules are not visible from the request list, and may already be strict.

### 13. The editor requests several hundred JavaScript files on load

**Observed.** The reload recorded 541 script responses from `/assets/`, each a distinct URL, nearly all named `page-<hash>-<hash>.js`. About 400 arrived in the first second, matching the 397 `modulepreload` links in the server-rendered HTML; the rest followed over the next two seconds (`reload-network.json`, `reload-doc.html`). All were `immutable` and a CDN cache hit. An earlier estimate of about a hundred files and two megabytes is not supported: the count is several times higher, and sizes were not captured, so no byte figure is given.

**Why it matters.** With HTTP/2 or 3 and a warm cache this is fast, and the reload's 814 ms load time says so. The cost is elsewhere: each module is a cache lookup, a parse and a link step; a cold cache on a slow connection pays several hundred round trips' worth of header overhead; and the preload list alone makes the HTML document about 240 KB. So many tiny chunks also compress worse than fewer larger ones.

**Suggested fix.** Set a minimum chunk size in the bundler so that modules which always load together ship together, aiming for tens of chunks on the critical path. Preload only what the first paint needs and let the router prefetch the rest on intent.

**Severity** Medium. **Confidence** Medium: the capture may count preloaded modules that were never executed, and fine-grained chunking is a defensible choice for cache stability across deploys.

### 14. The server-rendered HTML has the frame but not the conversation

**Observed.** The reloaded document contains the sidebar, header and panel layout, but none of the thread's message text (`reload-doc.html`; the user's message from the thread does not occur in it). The messages arrive by `fetch` about 1.9 seconds after the reload began (`reload-network.json`).

**Why it matters.** The page pays for server rendering, a 240 KB document and hydration, and still shows an empty transcript until a client request returns. The user's eye goes to the conversation; that is the content the server should have sent.

**Suggested fix.** Load the active thread's most recent messages in the route loader and render them on the server, streaming them in a suspense boundary if the query is slow. The dehydrated data then also removes one of the duplicate fetches of item 9.

**Severity** Medium. **Confidence** High. This may be deliberate, to keep the shell cacheable or the first byte fast.

### 15. Icon buttons without names, no `h1`, no live region for the transcript

**Observed.** In the composer, the capture-tools button and the attach-menu button are 28 by 28 px icons with no text, no `aria-label` and no `title` (`composer.json`). The server-rendered editor page has two `h2` elements and no `h1`. No element has `role="log"`, and the only `aria-live` region is the toast container (`reload-doc.html`).

**Why it matters.** A screen reader announces the two buttons as "button" and nothing more. Without a top-level heading, heading navigation has no anchor. Without a live region on the transcript, a streamed reply is silent: a blind user sends a message and hears nothing until they go looking. The 28 px targets clear the 24 px minimum of WCAG 2.2 but are small for touch, and the composer is where a phone user spends their time.

**Suggested fix.** Give every icon-only button an `aria-label`; a tooltip that appears on hover is not a name. Make the app's title the `h1`. Mark the message list `role="log"` with `aria-live="polite"`, and announce complete sentences or the finished reply, not every token. Raise composer targets to 40 px on coarse pointers.

**Severity** Medium. **Confidence** Medium: the button names were read from the DOM at rest, and a library may add a name on focus that this capture missed.

### 16. The preview sandbox allows nearly everything

**Observed.** The iframe's `sandbox` attribute lists eleven tokens, including `allow-scripts`, `allow-same-origin`, `allow-popups` and `allow-popups-to-escape-sandbox` (`fingerprint.json`).

**Why it matters.** Less than the usual warning about `allow-scripts` with `allow-same-origin` suggests. That pair is dangerous when the framed document shares the parent's origin, because it can then remove its own sandbox. Here the preview is on a different registrable domain, so the real boundary is the origin, and the generated app needs its own origin for storage and sockets. What remains is that the sandbox adds little: popups escape it, so generated code can open an unsandboxed window, and downloads and modals are allowed.

**Suggested fix.** Keep the separate domain, which is the control that matters. Drop `allow-popups-to-escape-sandbox` unless a feature needs it, so popups inherit the sandbox, and review whether `allow-downloads` and `allow-modals` are needed in a preview.

**Severity** Low. **Confidence** Medium. Downgraded from the candidate list for the reason above.

### 17. A `?file=` parameter leaks from Codebase into other sections

**Observed.** Opening Codebase adds `&file=src%2Froutes%2Findex.tsx` to the URL. The parameter then stays on the URL in Branding, Security and the AI Editor, and was still there on the reload (`tour.json`, field `url`; `reload-network.json`, document request).

**Why it matters.** The URL is the product's shareable state. A link copied from the AI Editor carries a file selection that means nothing there, and a source path is one more thing sent wherever the URL is sent (item 1). It is also a sign that section-local state is stored in a global place, and the next such parameter will do the same.

**Suggested fix.** Scope the parameter to the Codebase route so the router drops it on leaving, or clear it in that route's unmount. The `threadId` parameter, which is also carried everywhere, looks intentional, since the chat follows the user across sections.

**Severity** Low. **Confidence** High.

### 18. Two analytics scripts 404 and are refused on every load

**Observed.** Two requests under the Google tag relay path return 404 with an HTML body, and the browser refuses to execute them: "Refused to execute script … because its MIME type ('text/html') is not executable" (`console.json`, `reload-network.json`). One is the analytics tag for a measurement id.

**Why it matters.** The relay does not serve a path the tag manager asks for, so that tag's configuration never loads through it and whatever it was meant to measure is not measured, or falls back to another path. Two errors in the console on every page also train everyone to ignore the console.

**Suggested fix.** Add the missing route to the relay, or remove the tag that requests it. Add a check to the deploy that the editor loads with an empty console.

**Severity** Low. **Confidence** High.

### 19. The preview bridge sends every event twice

**Observed.** Each console line and each URL change from the preview arrives as two `postMessage` events: one in a bare `{type: "console", …}` or `{type: "url-change", …}` shape, and one as JSON-RPC 2.0 (`{"jsonrpc":"2.0","method":"console", …}`, `"navigation.urlChange"`). The editor's `ping` with the same `id` is posted two or three times, and the reply to one ping arrives twice (`postmessages.json`).

**Why it matters.** A chatty app doubles its serialisation and dispatch cost across the frame boundary, and the editor must deduplicate or show each console line twice. Two protocols are two surfaces to validate; a handler that checks the origin for one and forgets the other is the usual way a bridge bug appears. The repeated pings suggest more than one listener or bridge instance is alive.

**Suggested fix.** Finish the migration: have the preview script emit JSON-RPC only once the editor advertises support in its first message, and delete the legacy branch. Make sure one bridge instance exists per iframe and that it is torn down with its listener.

**Severity** Low. **Confidence** High.

### 20. Source file paths and component names ship in production HTML

**Observed.** Elements carry `data-loc` attributes with a source path and line, such as `site/app/org/$orgSlug/(console)/app/$appSlug/_components/chat/input/InputArea.tsx:1680`, and `data-sentry-component` / `data-sentry-element` attributes with component names. The server-rendered editor page alone has well over a hundred of each (`reload-doc.html`, `fingerprint.json`).

**Why it matters.** It is weight on every element of every response, repeated in the hydration payload. It also publishes the repository's layout, which files are large (a line number above two thousand in one component), and feature names not yet announced, to anyone who opens the inspector. The Sentry attributes have a purpose in error reports; `data-loc` is a development aid.

**Suggested fix.** Strip `data-loc` in production builds. If click-to-source is wanted on production for staff, gate the transform behind a build flag used for an internal deployment. Keep Sentry's component annotation only if the error tooling uses it, and limit it to interactive elements.

**Severity** Low. **Confidence** High.

## Candidates that were dropped

| Candidate | Outcome | Why |
| --- | --- | --- |
| Script CSP is report-only | Dropped | The capture recorded no security headers. The page does use script nonces, so some policy exists, but its mode cannot be read from the evidence |
| WebSocket token in the query string | Dropped, credited instead | The editor's socket authenticates in its first frame (see item 6). Only the preview's hot-reload socket has a query token |
| A 2 px wide "Cancel recording" button | Dropped | The button is 2 px wide at rest (`composer.json`), but the server HTML marks it `inert`, so it is neither focusable nor announced. It is a collapsed control, not a defect |
| Some calls repeated five to eight times | Corrected in item 3 | The most for one exact URL is four |
| About 100 JS files and 2 MB on load | Corrected in item 13 | The count is several hundred; byte sizes were not captured |
| Sandbox with `allow-scripts` and `allow-same-origin` | Downgraded to Low, item 16 | The frame is on a different registrable domain |

## What Hercules gets right

For balance, and because Zuesly copies several of these: the WebSocket authenticates in its first frame with a short-lived token and separate subscription tickets; the preview runs on its own domain; assets are content-hashed, immutable and served from the edge; the chat request sends one message instead of the whole history; the stream reports time-to-first-token and usage as message metadata; and the reload reached first contentful paint in about half a second.
