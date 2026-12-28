import type { Layout } from 'react-resizable-panels';

export const LAYOUT_COOKIE = 'zuesly-workbench';

/** The saved split, or undefined for anything that is not exactly two finite panel sizes. */
export function parseLayout(raw: string | undefined): Layout | undefined {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return undefined;
    const { tools, preview } = value as Record<string, unknown>;
    return typeof tools === 'number' && typeof preview === 'number' && Number.isFinite(tools + preview)
      ? { tools, preview }
      : undefined;
  } catch {
    return undefined;
  }
}
