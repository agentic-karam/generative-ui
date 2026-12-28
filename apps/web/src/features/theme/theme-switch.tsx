'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { parseTheme, THEME_COOKIE, type Theme, themeAttribute } from './theme';

const OPTIONS: { value: Theme; label: React.ReactNode }[] = [
  { value: 'system', label: <Monitor aria-label="System" /> },
  { value: 'light', label: <Sun aria-label="Light" /> },
  { value: 'dark', label: <Moon aria-label="Dark" /> },
];

export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document === 'undefined' ? 'system' : parseTheme(document.documentElement.dataset.theme),
  );

  function choose(next: Theme) {
    setTheme(next);
    const attribute = themeAttribute(next);
    if (attribute) document.documentElement.dataset.theme = attribute;
    else delete document.documentElement.dataset.theme;
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in Firefox or Safari
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return <Segmented label="Theme" value={theme} options={OPTIONS} onChange={choose} className="w-full" />;
}
