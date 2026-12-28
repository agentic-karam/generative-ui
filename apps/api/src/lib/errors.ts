import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** An error the client is meant to see: a stable `code` to branch on and a sentence to show. */
export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'not_found', `${what} not found`);
export const forbidden = () => new HttpError(403, 'forbidden', 'You do not have access to this');
export const unauthorized = () => new HttpError(401, 'unauthorized', 'Sign in to continue');
export const conflict = (code: string, message: string) => new HttpError(409, code, message);
export const tooMany = (retryAfterSec: number) =>
  new HttpError(429, 'rate_limited', `Too many requests. Try again in ${retryAfterSec}s`);
