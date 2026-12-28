import { describe, expect, it } from 'vitest';
import { parseTheme, themeAttribute } from './theme';

describe('parseTheme', () => {
  it('falls back to system for a missing or unknown cookie', () => {
    expect(parseTheme(undefined)).toBe('system');
    expect(parseTheme('sepia')).toBe('system');
    expect(parseTheme('dark')).toBe('dark');
  });

  it('writes no attribute for system', () => {
    expect(themeAttribute('system')).toBeUndefined();
    expect(themeAttribute('light')).toBe('light');
  });
});
