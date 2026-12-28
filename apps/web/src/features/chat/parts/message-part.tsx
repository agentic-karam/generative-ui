import type { ZueslyMessagePart } from '@zuesly/contracts';
import { AskChoicePart } from './ask-choice-part';
import { DeleteFilePart } from './delete-file-part';
import { ReasoningPart } from './reasoning-part';
import { SimpleToolPart } from './simple-tool-part';
import { TextPart } from './text-part';
import { VersionPart } from './version-part';
import { WriteFilePart } from './write-file-part';

type Props = { part: ZueslyMessagePart; live: boolean };

/**
 * Generative UI in one switch: the server never sends markup, it sends typed
 * parts, and this maps each part type to the component that renders it.
 * `ZueslyMessagePart` is derived from the tool and data schemas the api uses,
 * so a new tool is a type error here until it has a case.
 */
export function MessagePart({ part, live }: Props) {
  switch (part.type) {
    case 'text':
      return part.text ? <TextPart text={part.text} live={live && part.state === 'streaming'} /> : null;
    case 'reasoning':
      return part.text ? <ReasoningPart text={part.text} streaming={part.state === 'streaming'} /> : null;
    case 'tool-writeFile':
      return <WriteFilePart part={part} />;
    case 'tool-askChoice':
      return <AskChoicePart part={part} />;
    case 'tool-deleteFile':
      return <DeleteFilePart part={part} />;
    case 'tool-readFile':
    case 'tool-listFiles':
    case 'tool-updateRoadmap':
      return <SimpleToolPart part={part} />;
    case 'data-version':
      return <VersionPart data={part.data} />;
    // `data-file-change` is shown by its tool card; step boundaries, sources and files carry no UI here.
    default:
      return null;
  }
}
