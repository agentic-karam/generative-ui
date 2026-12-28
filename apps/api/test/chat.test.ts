import { describe, expect, it } from 'vitest';
import { createTestApp, readChunks, signIn, userMessage } from './helpers.ts';

describe('chat run', () => {
  it('streams a build, writes files, snapshots a version and persists the reply', async () => {
    const { client, orgSlug } = await signIn();
    const { app, thread } = await createTestApp(client, orgSlug);

    const res = await client.send('POST', '/api/chat', { id: thread.id, message: userMessage('build a todo list') });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const chunks = await readChunks(res);
    const types = chunks.map((c) => c.type);

    expect(types[0]).toBe('start');
    expect(types.at(-1)).toBe('finish');
    expect(types).toContain('reasoning-delta');
    expect(types).toContain('tool-input-delta');
    expect(types).toContain('tool-output-available');
    expect(types).toContain('data-file-change');
    expect(types).toContain('data-version');

    const files = (await (await client.get(`/api/apps/${app.id}/files`)).json()) as { files: { path: string }[] };
    expect(files.files.map((f) => f.path)).toEqual(['app.js', 'index.html', 'styles.css']);

    const versions = (await (await client.get(`/api/apps/${app.id}/versions`)).json()) as {
      versions: { number: number; kind: string }[];
    };
    expect(versions.versions[0]).toMatchObject({ number: 2, kind: 'ai' });

    const stored = (await (await client.get(`/api/threads/${thread.id}`)).json()) as {
      thread: { activeRunId: string | null; title: string };
      messages: { role: string; parts: { type: string }[]; metadata?: { finishedAt?: number } }[];
    };
    expect(stored.thread.activeRunId).toBeNull();
    expect(stored.thread.title).toBe('build a todo list');
    expect(stored.messages.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(stored.messages[1]!.parts.some((p) => p.type === 'tool-writeFile')).toBe(true);
    expect(stored.messages[1]!.parts.some((p) => p.type === 'data-agent-phase')).toBe(false);
    expect(stored.messages[1]!.metadata?.finishedAt).toBeTypeOf('number');
  });

  it('records the run so a finished stream can be replayed chunk for chunk', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    const live = await readChunks(
      await client.send('POST', '/api/chat', { id: thread.id, message: userMessage('counter') }),
    );

    const { runs } = (await (await client.get(`/api/threads/${thread.id}/runs`)).json()) as {
      runs: { id: string; status: string; chunkCount: number }[];
    };
    expect(runs[0]).toMatchObject({ status: 'completed', chunkCount: live.length });

    const { chunks } = (await (await client.get(`/api/threads/${thread.id}/runs/${runs[0]!.id}/chunks`)).json()) as {
      chunks: { chunk: unknown }[];
    };
    expect(chunks.map((c) => c.chunk)).toEqual(live);
  });

  it('answers 204 on the resume endpoint when nothing is generating', async () => {
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    expect((await client.get(`/api/chat/${thread.id}/stream`)).status).toBe(204);
  });

  it('pauses on askChoice and continues once the browser sends the answer', async () => {
    const { client, orgSlug } = await signIn();
    const { app, thread } = await createTestApp(client, orgSlug);

    const first = await readChunks(
      await client.send('POST', '/api/chat', { id: thread.id, message: userMessage('not sure, ask me') }),
    );
    const call = first.find((c) => c.type === 'tool-input-available')!;
    expect(call.toolName).toBe('askChoice');
    expect(first.some((c) => c.type === 'tool-output-available')).toBe(false);

    const paused = (await (await client.get(`/api/threads/${thread.id}`)).json()) as {
      messages: { id: string; role: string; parts: Record<string, unknown>[] }[];
    };
    const assistant = paused.messages[1]!;
    const answered = {
      ...assistant,
      parts: assistant.parts.map((p) =>
        p.type === 'tool-askChoice' ? { ...p, state: 'output-available', output: { answer: 'Counter' } } : p,
      ),
    };

    const second = await readChunks(await client.send('POST', '/api/chat', { id: thread.id, message: answered }));
    expect(second[0]).toMatchObject({ type: 'start', messageId: assistant.id });
    expect(second.some((c) => c.type === 'data-version')).toBe(true);

    const files = (await (await client.get(`/api/apps/${app.id}/files`)).json()) as { files: unknown[] };
    expect(files.files).toHaveLength(3);
    const after = (await (await client.get(`/api/threads/${thread.id}`)).json()) as { messages: unknown[] };
    expect(after.messages).toHaveLength(2);
  });

  it('refuses a second run on a thread that is still generating', async () => {
    process.env.ZUESLY_MOCK_DELAY_MS = '0';
    const { client, orgSlug } = await signIn();
    const { thread } = await createTestApp(client, orgSlug);
    const [a, b] = await Promise.all([
      client.send('POST', '/api/chat', { id: thread.id, message: userMessage('todo') }),
      client.send('POST', '/api/chat', { id: thread.id, message: userMessage('counter') }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    await Promise.all([a.text(), b.text()]);
  });

  it('hides another owner`s thread behind a 404', async () => {
    const owner = await signIn();
    const stranger = await signIn('Stranger');
    const { thread } = await createTestApp(owner.client, owner.orgSlug);
    expect((await stranger.client.get(`/api/threads/${thread.id}`)).status).toBe(404);
    expect(
      (await stranger.client.send('POST', '/api/chat', { id: thread.id, message: userMessage('hi') })).status,
    ).toBe(404);
  });
});
