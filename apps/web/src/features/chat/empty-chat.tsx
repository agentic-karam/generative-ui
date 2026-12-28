import { Sparkles } from 'lucide-react';

const SUGGESTIONS = [
  'Build a todo list for my week',
  'Make the accent colour teal',
  'Ask me what kind of app to build',
  'Remove the script file',
];

/** The suggestions double as a tour of the stream: a build, an edit, a client-answered tool and an approval. */
export function EmptyChat({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <Sparkles aria-hidden className="size-6 text-brand" />
      <div>
        <h2 className="text-base font-semibold">What should we build?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Describe the app, or start from one of these.</p>
      </div>
      <ul className="flex max-w-sm flex-wrap justify-center gap-1.5">
        {SUGGESTIONS.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => onPick(text)}
              className="rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-muted"
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
