export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error';
export type ConsoleEntry = { id: number; level: ConsoleLevel; text: string; at: number };

/** The element the owner clicked in select mode, as the bridge describes it. */
export type Selection = {
  file: string;
  nodePath: number[];
  tag: string;
  /** Null when the element has child elements: only leaf text is editable. */
  text: string | null;
  styles: Record<string, string>;
};

export type BridgeInbound =
  | { type: 'ready'; file: string; title: string }
  | ({ type: 'select' } & Selection)
  | { type: 'console'; level: ConsoleLevel; text: string };

export type BridgeOutbound =
  | { type: 'ping' }
  | { type: 'mode'; mode: 'off' | 'select' }
  | { type: 'deselect' }
  | { type: 'apply'; nodePath: number[]; styles: Record<string, string>; text?: string };
