import { resolveModel } from './agent/model.ts';
import { createApp } from './http/app.ts';

// The entry a serverless host loads: it wants the app as the default export and owns the listener
// itself. `server.ts` is the long-running entry, with its own port and shutdown handling.
resolveModel();

export default createApp();
