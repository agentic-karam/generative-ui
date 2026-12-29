import type { Hono } from 'hono';
import { resolveModel } from './agent/model.ts';
import { createApp } from './http/app.ts';

// The entry a serverless host loads: it wants the app as the default export and owns the listener
// itself. Vercel only accepts an entry that imports `hono` in its own text, which the bundle keeps.
resolveModel();

const app: Hono = createApp();

export default app;
