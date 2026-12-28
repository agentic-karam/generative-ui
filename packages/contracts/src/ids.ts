const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function encodeTime(ms: number): string {
  let out = '';
  for (let i = 0; i < 10; i++) {
    out = ALPHABET[ms % 32] + out;
    ms = Math.floor(ms / 32);
  }
  return out;
}

function encodeRandom(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join('');
}

/** A ULID: 26 chars, sorts by creation time, so an id doubles as a keyset cursor. */
export function ulid(now: number = Date.now()): string {
  return encodeTime(now) + encodeRandom();
}

export const ULID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/;
