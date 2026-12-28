import type { ZueslyUIMessage } from '@zuesly/contracts';

export function UserMessage({ message }: { message: ZueslyUIMessage }) {
  const text = message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('');
  const images = message.parts.filter((part) => part.type === 'file' && part.mediaType.startsWith('image/'));

  return (
    <article aria-label="You" className="flex flex-col items-end gap-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5">
          {images.map((part) =>
            part.type === 'file' ? (
              // biome-ignore lint/performance/noImgElement: a data URL has nothing for the image optimiser to do
              <img
                key={part.url.slice(-32)}
                src={part.url}
                alt={part.filename ?? 'Attachment'}
                className="size-20 rounded-md border object-cover"
              />
            ) : null,
          )}
        </div>
      )}
      {text && (
        <p className="max-w-[85%] rounded-xl glass-chip px-3 py-2 text-sm whitespace-pre-wrap shadow-raised">{text}</p>
      )}
    </article>
  );
}
