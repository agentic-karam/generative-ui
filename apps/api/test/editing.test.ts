import { describe, expect, it } from 'vitest';
import { api, createTestApp, readChunks, signIn, userMessage } from './helpers.ts';

type Stored = { messages: { id: string; role: string; parts: Record<string, unknown>[] }[] };

async function build(client: Awaited<ReturnType<typeof signIn>>['client'], threadId: string, text: string) {
  return readChunks(await client.send('POST', '/api/chat', { id: threadId, message: userMessage(text) }));
}

describe('tool approval', () => {
  it('holds deleteFile until the owner answers, and keeps the file when denied', async () => {
    const { client, orgSlug } = await signIn();
    const { app, thread } = await createTestApp(client, orgSlug);
    await build(client, thread.id, 'build a counter');

    const asked = await build(client, thread.id, 'remove the script file');
    expect(asked.map((c) => c.type)).toContain('tool-approval-request');

    const { messages } = (await (await client.get(`/api/threads/${thread.id}`)).json()) as Stored;
    const assistant = messages.at(-1)!;
    const part = assistant.parts.find((p) => p.type === 'tool-deleteFile')!;
    expect(part.state).toBe('approval-requested');

    const approval = part.approval as { id: string };
    const answered = {
      ...assistant,
      parts: assistant.parts.map((p) =>
        p === part ? { ...p, state: 'approval-responded', approval: { id: approval.id, approved: false } } : p,
      ),
    };
    const after = await readChunks(await client.send('POST', '/api/chat', { id: thread.id, message: answered }));
    expect(after.map((c) => c.type)).toContain('tool-output-denied');

    const { files } = (await (await client.get(`/api/apps/${app.id}/files`)).json()) as { files: { path: string }[] };
    expect(files.map((f) => f.path)).toContain('app.js');
  });
});

describe('regenerate', () => {
  it('replaces the last assistant message instead of adding one', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    await build(client, thread.id, 'build a counter');
    const before = (await (await client.get(`/api/threads/${thread.id}`)).json()) as Stored;

    const res = await client.send('POST', '/api/chat', {
      id: thread.id,
      trigger: 'regenerate-message',
      messageId: before.messages[1]!.id,
    });
    expect((await readChunks(res)).at(-1)?.type).toBe('finish');

    const after = (await (await client.get(`/api/threads/${thread.id}`)).json()) as Stored;
    expect(after.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(after.messages[1]!.id).not.toBe(before.messages[1]!.id);
  });
});

describe('visual edits and previews', () => {
  it('rewrites the element at a node path and snapshots a visual version', async () => {
    const { client, orgSlug } = await signIn();
    const { app, thread } = await createTestApp(client, orgSlug);
    await build(client, thread.id, 'build a counter');

    const html = (await (await client.get(`/api/apps/${app.id}/files/content?path=index.html`)).json()) as {
      content: string;
    };
    expect(html.content).toContain('<h1');

    const res = await client.send('POST', `/api/apps/${app.id}/visual-edits`, {
      edits: [{ file: 'index.html', nodePath: [0, 0], styles: { color: '#ff0000' }, text: 'Edited title' }],
    });
    const body = (await res.json()) as { applied: number; version: { kind: string } };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ applied: 1, version: { kind: 'visual' } });

    const edited = (await (await client.get(`/api/apps/${app.id}/files/content?path=index.html`)).json()) as {
      content: string;
    };
    expect(edited.content).toContain('Edited title');
    expect(edited.content).toContain('color: #ff0000');
  });

  it('serves a preview to a valid token only, with the bridge injected and framing locked down', async () => {
    const { client, orgSlug } = await signIn();
    const { app, thread } = await createTestApp(client, orgSlug);
    await build(client, thread.id, 'build a counter');
    const shell = (await (await client.get(`/api/orgs/${orgSlug}/apps/${app.slug}`)).json()) as {
      previewToken: string;
    };

    const page = await api.request(`/preview/${shell.previewToken}/index.html`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('data-zuesly-bridge');
    expect(page.headers.get('content-security-policy')).toContain('frame-ancestors');

    const forged = `${shell.previewToken.slice(0, -4)}AAAA`;
    expect((await api.request(`/preview/${forged}/index.html`)).status).toBe(403);
  });

  it('refuses another owner', async () => {
    const owner = await signIn();
    const { app } = await createTestApp(owner.client, owner.orgSlug);
    const stranger = await signIn('Stranger');
    const res = await stranger.client.send('POST', `/api/apps/${app.id}/visual-edits`, {
      edits: [{ file: 'index.html', nodePath: [0], styles: {} }],
    });
    expect(res.status).toBe(404);
  });
});

describe('thread integrity', () => {
  it('keeps the thread usable when the owner types past an unanswered question', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    const asked = await build(client, thread.id, 'not sure, ask me');
    expect(asked.some((c) => c.toolName === 'askChoice')).toBe(true);

    const next = await build(client, thread.id, 'build a counter');
    expect(next.map((c) => c.type)).not.toContain('error');
    expect(next.at(-1)?.type).toBe('finish');

    const { messages } = (await (await client.get(`/api/threads/${thread.id}`)).json()) as Stored;
    expect(messages[1]!.parts.find((p) => p.type === 'tool-askChoice')?.state).toBe('output-error');
  });

  it('refuses a message whose id already belongs to another thread', async () => {
    const { client, orgSlug } = await signIn();
    const first = await createTestApp(client, orgSlug);
    const second = await createTestApp(client, orgSlug, 'another app');
    const original = userMessage('build a counter');
    await readChunks(await client.send('POST', '/api/chat', { id: first.thread.id, message: original }));

    const forged = { ...original, parts: [{ type: 'text', text: 'overwritten' }] };
    const res = await client.send('POST', '/api/chat', { id: second.thread.id, message: forged });
    expect(res.status).toBe(400);

    const { messages } = (await (await client.get(`/api/threads/${first.thread.id}`)).json()) as Stored;
    expect(messages[0]!.parts[0]!.text).toBe('build a counter');
  });

  it('regenerates the last reply when no message id is given', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    await build(client, thread.id, 'build a counter');
    const res = await client.send('POST', '/api/chat', { id: thread.id, trigger: 'regenerate-message' });
    expect((await readChunks(res)).at(-1)?.type).toBe('finish');
    const { messages } = (await (await client.get(`/api/threads/${thread.id}`)).json()) as Stored;
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('records a run whose model failed as failed', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    const chunks = await build(client, thread.id, 'please fail now');
    expect(chunks.find((c) => c.type === 'error')?.errorText).toBe('The mock model was asked to fail.');
    const { runs } = (await (await client.get(`/api/threads/${thread.id}/runs`)).json()) as {
      runs: { status: string }[];
    };
    expect(runs[0]!.status).toBe('failed');
  });
});
