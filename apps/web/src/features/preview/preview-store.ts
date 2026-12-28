import type { BridgeInbound, BridgeOutbound, ConsoleEntry, Selection } from './bridge-types';

export type PreviewState = {
  reloadKey: number;
  ready: boolean;
  title: string;
  console: ConsoleEntry[];
  selection: Selection | null;
};

const CONSOLE_LIMIT = 500;

/**
 * The preview iframe's state, kept outside React so the chat can reload the
 * preview and the visual editor can read a selection without either owning
 * the iframe. One store per open app.
 */
export function createPreviewStore() {
  let state: PreviewState = { reloadKey: 0, ready: false, title: '', console: [], selection: null };
  let frame: HTMLIFrameElement | null = null;
  let nextId = 0;
  const listeners = new Set<() => void>();

  function set(patch: Partial<PreviewState>) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function receive(message: BridgeInbound) {
    if (message.type === 'ready') set({ ready: true, title: message.title });
    if (message.type === 'select') set({ selection: message });
    if (message.type === 'console') {
      const entry = { id: nextId++, level: message.level, text: message.text, at: Date.now() };
      set({ console: [...state.console, entry].slice(-CONSOLE_LIMIT) });
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Trap: the frame can finish loading before it is attached here, so its `ready` is lost; `ping` asks for it again. */
    attach(element: HTMLIFrameElement | null) {
      frame = element;
      element?.contentWindow?.postMessage({ type: 'ping' } satisfies BridgeOutbound, '*');
    },
    /** Trap: the iframe's origin is opaque (sandboxed), so `event.origin` is "null"; identity is the window itself. */
    handleMessage(event: MessageEvent) {
      if (!frame || event.source !== frame.contentWindow) return;
      if (event.data?.source === 'zuesly-preview') receive(event.data as BridgeInbound);
    },
    post(message: BridgeOutbound) {
      frame?.contentWindow?.postMessage(message, '*');
    },
    reload() {
      set({ reloadKey: state.reloadKey + 1, ready: false, selection: null });
    },
    clearConsole: () => set({ console: [] }),
    clearSelection: () => set({ selection: null }),
  };
}

export type PreviewStore = ReturnType<typeof createPreviewStore>;
