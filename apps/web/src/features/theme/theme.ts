export const THEME_COOKIE = 'zuesly-theme';

export type Theme = 'system' | 'light' | 'dark';

/** The stored choice, or `system` for a missing or unknown value. */
export function parseTheme(raw: string | undefined): Theme {
  return raw === 'light' || raw === 'dark' ? raw : 'system';
}

/** `system` is the absence of the attribute, which leaves the choice to the browser's colour scheme. */
export function themeAttribute(theme: Theme): 'light' | 'dark' | undefined {
  return theme === 'system' ? undefined : theme;
}
