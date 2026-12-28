import { ulid } from '@zuesly/contracts';
import { createApp } from '../src/http/app.ts';

process.env.ZUESLY_MOCK_DELAY_MS = '0';

export const api = createApp();

export type Client = {
  get: (path: string) => Promise<Response>;
  send: (method: string, path: string, json?: unknown) => Promise<Response>;
};

export async function signIn(name = 'Test Owner'): Promise<{ client: Client; orgSlug: string }> {
  const email = `owner-${ulid().toLowerCase()}@example.test`;
  const login = await api.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, name }),
  });
  const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  const session = (await login.json()) as { orgs: { slug: string }[] };
  const client: Client = {
    get: async (path) => api.request(path, { headers: { cookie } }),
    send: async (method, path, json) =>
      api.request(path, {
        method,
        headers: { cookie, 'content-type': 'application/json' },
        body: json === undefined ? undefined : JSON.stringify(json),
      }),
  };
  return { client, orgSlug: session.orgs[0]!.slug };
}

export async function createTestApp(client: Client, orgSlug: string, prompt = 'todo list') {
  const res = await client.send('POST', `/api/orgs/${orgSlug}/apps`, { prompt });
  return (await res.json()) as { app: { id: string; slug: string }; thread: { id: string } };
}

export function userMessage(text: string) {
  return { id: ulid(), role: 'user', parts: [{ type: 'text', text }] };
}

/** Reads a UI message stream response to its end and returns the parsed chunks. */
export async function readChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: ') && frame !== 'data: [DONE]')
    .map((frame) => JSON.parse(frame.slice(6)));
}
