import type { ZueslyUIMessage } from '@zuesly/contracts';
import { memo } from 'react';
import { MessageMeta } from './message-meta';
import { MessagePart } from './parts/message-part';
import { UserMessage } from './user-message';

type Props = { message: ZueslyUIMessage; live: boolean };

/** Memoised: while the last message streams, the ones above it keep their props and do not re-render. */
export const Message = memo(function Message({ message, live }: Props) {
  if (message.role === 'user') return <UserMessage message={message} />;

  return (
    <article aria-label="Assistant" className="flex flex-col gap-2.5 text-sm">
      {message.parts.map((part, index) => (
        // Parts only ever append or update in place, so the index is a stable identity.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <MessagePart key={index} part={part} live={live && index === message.parts.length - 1} />
      ))}
      {!live && <MessageMeta message={message} />}
    </article>
  );
});
