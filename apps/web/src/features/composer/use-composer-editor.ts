'use client';

import Placeholder from '@tiptap/extension-placeholder';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useRef } from 'react';

type Options = { placeholder: string; onSubmit: () => void; autoFocus?: boolean };

const PLAIN_TEXT_ONLY = {
  heading: false,
  blockquote: false,
  codeBlock: false,
  horizontalRule: false,
  bulletList: false,
  orderedList: false,
  listItem: false,
  bold: false,
  italic: false,
  strike: false,
  code: false,
} as const;

/**
 * ProseMirror as a plain-text input: it grows with its content and keeps undo
 * across programmatic inserts (dictation), which a textarea does not.
 */
export function useComposerEditor({ placeholder, onSubmit, autoFocus }: Options) {
  const submit = useRef(onSubmit);
  submit.current = onSubmit;

  return useEditor({
    // Next renders this component on the server first; ProseMirror needs a DOM.
    immediatelyRender: false,
    autofocus: autoFocus ? 'end' : false,
    extensions: [StarterKit.configure(PLAIN_TEXT_ONLY), Placeholder.configure({ placeholder })],
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': placeholder,
        class:
          'composer-input scrollbar-thin max-h-48 min-h-[3.25rem] overflow-y-auto px-1.5 py-1 text-sm outline-none',
      },
      handleKeyDown(_view, event) {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return false;
        submit.current();
        return true;
      },
    },
  });
}
