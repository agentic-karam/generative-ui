'use client';

import { Streamdown } from 'streamdown';

/** Markdown that tolerates being cut mid-token: an unclosed `**` or code fence renders as if it were closed. */
export function TextPart({ text, live }: { text: string; live: boolean }) {
  return (
    <Streamdown isAnimating={live} className="prose-zuesly text-sm leading-relaxed">
      {text}
    </Streamdown>
  );
}
