const storageKey = (threadId: string) => `zuesly:pending-prompt:${threadId}`;

/** The home page creates the app, then hands its prompt to the editor through sessionStorage so the first run starts there. */
export function stashPendingPrompt(threadId: string, text: string) {
  sessionStorage.setItem(storageKey(threadId), text);
}

export function takePendingPrompt(threadId: string): string | null {
  const text = sessionStorage.getItem(storageKey(threadId));
  if (text !== null) sessionStorage.removeItem(storageKey(threadId));
  return text;
}
