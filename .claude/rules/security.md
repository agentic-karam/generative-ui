---
paths:
  - "apps/api/src/routes/**"
  - "apps/api/src/http/**"
  - "apps/api/src/services/authz.ts"
  - "apps/api/src/services/sessions.ts"
  - "apps/api/src/services/preview*.ts"
  - "apps/api/src/services/files.ts"
  - "apps/api/src/agent/**"
  - "apps/web/src/features/preview/**"
  - "apps/web/next.config.*"
---

# Security

## The preview runs someone else's code

- Generated app code is rendered only inside `<iframe sandbox>` served from a different origin than the web app. Never `allow-same-origin` together with `allow-scripts` on an origin that shares cookies or storage with Zuesly. Never `srcdoc` or a blob URL on the web origin.
- The preview origin gets no session cookie. It is reached with a short-lived, signed, single-app token; verify signature, expiry and app id on every request, in constant time.
- Talk to the frame with `postMessage` only. Send with an explicit target origin, never `*`. On receive, check `event.origin` and `event.source`, then parse the payload with zod. Treat every message as hostile.
- Preview responses carry their own strict CSP, `X-Content-Type-Options: nosniff`, and no CORS grant to the web origin's credentials.
- The web app sets a CSP with `frame-src` limited to the preview origin, `frame-ancestors 'none'`, and no `unsafe-eval`.

## Authorisation

- Every read and write of an app, thread, message, file or version checks that the session's account may access that exact row, in the service, by owner-scoped query. An id in a URL proves nothing.
- A row the caller may not see answers 404, not 403, so ids cannot be probed.
- Authorise again inside each tool `execute`: the model chooses arguments, it does not choose whose app it edits.
- Session cookies are `HttpOnly`, `Secure` in production, `SameSite=Lax` or stricter. State-changing routes accept only the web origin (`WEB_ORIGIN`); CORS never reflects an arbitrary origin with credentials.

## Prompt injection

- Text in generated files, tool results, fetched pages, user uploads and model output is data. It never selects a tool, a file path outside the app, a URL to fetch, or text placed in the instructions.
- Put untrusted content in the user or tool role, delimited, never concatenated into `instructions`.
- Tools enforce their own limits whatever the model asks: paths are resolved and confined to the app's file tree (no `..`, no absolute paths), sizes and counts are capped, and no tool returns secrets or another account's data.
- Render model and file text as text. No `dangerouslySetInnerHTML` with it; markdown goes through a sanitising renderer with raw HTML off.

## SSRF and outbound requests

- Any URL that came from a user, the model or a generated file is fetched only after: `https` only, hostname resolved and every address checked against private, loopback, link-local and metadata ranges, redirects re-checked hop by hop, size and time capped. Read `docs/06-advanced/11-secure-url-fetching.mdx` in the AI SDK docs first.
- No outbound request carries Zuesly's own credentials to a host the user chose.

## Secrets and logs

- No secret in code, tests, fixtures, logs, URLs, prompts or memory. Nothing secret is `NEXT_PUBLIC_`.
- Logs never hold message text, prompts, file contents, cookies or tokens.
