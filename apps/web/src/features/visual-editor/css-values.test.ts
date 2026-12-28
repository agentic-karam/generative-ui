import { expect, it } from 'vitest';
import { isTransparent, px, rgbToHex } from './css-values';

it('converts computed colours to hex', () => {
  expect(rgbToHex('rgb(110, 86, 207)')).toBe('#6e56cf');
  expect(rgbToHex('rgba(0, 0, 0, 0)')).toBe('#000000');
  expect(rgbToHex('nonsense')).toBe('#000000');
});

it('recognises a transparent background', () => {
  expect(isTransparent('rgba(0, 0, 0, 0)')).toBe(true);
  expect(isTransparent('rgb(0, 0, 0)')).toBe(false);
});

it('reads pixel lengths', () => {
  expect(px('17.6px')).toBe(18);
  expect(px(undefined)).toBe(0);
});
