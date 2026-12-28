import { expect, it } from 'vitest';
import { parseLayout } from './layout-cookie';

it('accepts a saved split and rejects everything else', () => {
  expect(parseLayout('{"tools":35,"preview":65}')).toEqual({ tools: 35, preview: 65 });
  expect(parseLayout(undefined)).toBeUndefined();
  expect(parseLayout('{"tools":"35"}')).toBeUndefined();
  expect(parseLayout('not json')).toBeUndefined();
});
