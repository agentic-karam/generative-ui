import { Hono } from 'hono';
import * as files from '../services/files.ts';
import {
  contentTypeFor,
  EMPTY_PREVIEW,
  instrumentHtml,
  PREVIEW_HEADERS,
  verifyPreviewToken,
} from '../services/preview.ts';

export const previewRoutes = new Hono();

/** Serves an app's files to the sandboxed iframe. No session here: the signed token in the path is the grant. */
previewRoutes.get('/:token/*', async (c) => {
  const target = verifyPreviewToken(c.req.param('token'));
  if (!target) return c.text('This preview link has expired. Reload the editor.', 403);

  const prefix = `/preview/${c.req.param('token')}/`;
  const path = decodeURIComponent(c.req.path.slice(prefix.length)) || 'index.html';
  const content =
    target.version === null
      ? ((await files.readFile(target.appId, path))?.content ?? null)
      : await files.readVersionFile(target.appId, target.version, path);

  if (content === null) {
    if (path !== 'index.html') return c.text('Not found', 404, PREVIEW_HEADERS);
    return c.body(instrumentHtml(EMPTY_PREVIEW, path), 200, {
      ...PREVIEW_HEADERS,
      'content-type': contentTypeFor(path),
    });
  }
  const payload = path.endsWith('.html') ? instrumentHtml(content, path) : content;
  return c.body(payload, 200, { ...PREVIEW_HEADERS, 'content-type': contentTypeFor(path) });
});
