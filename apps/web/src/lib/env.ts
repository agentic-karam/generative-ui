import 'server-only';

/** Where the browser loads preview iframes from: the api's public origin, deliberately not this app's. */
export const PREVIEW_ORIGIN = process.env.PREVIEW_ORIGIN ?? 'http://localhost:4210';
