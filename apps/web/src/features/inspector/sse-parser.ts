/**
 * Incremental Server-Sent Events parser. Bytes arrive in arbitrary slices, so
 * a frame can be cut anywhere, including inside a multi-byte character: the
 * stream-mode TextDecoder holds the partial character, `buffer` the partial frame.
 */
export function createSseParser(onData: (data: string) => void) {
  const decoder = new TextDecoder();
  let buffer = '';

  function drain() {
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(line.startsWith('data: ') ? 6 : 5))
        .join('\n');
      if (data) onData(data);
      boundary = buffer.indexOf('\n\n');
    }
  }

  return {
    push(bytes: Uint8Array) {
      buffer += decoder.decode(bytes, { stream: true }).replaceAll('\r\n', '\n');
      drain();
    },
    end() {
      buffer += `${decoder.decode()}\n\n`;
      drain();
    },
  };
}
