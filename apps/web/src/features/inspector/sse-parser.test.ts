import { describe, expect, it } from 'vitest';
import { createSseParser } from './sse-parser';

const bytes = (text: string) => new TextEncoder().encode(text);

function collect() {
  const frames: string[] = [];
  return { frames, parser: createSseParser((data) => frames.push(data)) };
}

describe('createSseParser', () => {
  it('emits one data payload per frame', () => {
    const { frames, parser } = collect();
    parser.push(bytes('data: {"a":1}\n\ndata: {"b":2}\n\n'));
    expect(frames).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('joins a frame split across pushes, at any byte', () => {
    const wire = bytes('data: {"text":"héllo ✓"}\n\ndata: [DONE]\n\n');
    for (let cut = 1; cut < wire.length; cut++) {
      const { frames, parser } = collect();
      parser.push(wire.slice(0, cut));
      parser.push(wire.slice(cut));
      expect(frames).toEqual(['{"text":"héllo ✓"}', '[DONE]']);
    }
  });

  it('ignores comments and keep-alives, and accepts CRLF', () => {
    const { frames, parser } = collect();
    parser.push(bytes(': keepalive\n\nevent: x\r\ndata: 1\r\n\r\n'));
    expect(frames).toEqual(['1']);
  });

  it('flushes a final frame that has no trailing blank line', () => {
    const { frames, parser } = collect();
    parser.push(bytes('data: tail'));
    parser.end();
    expect(frames).toEqual(['tail']);
  });
});
