'use client';

import type { Editor } from '@tiptap/react';
import type { FileUIPart } from 'ai';
import { useEffect, useRef } from 'react';
import { useHydrated } from '@/lib/local-data';
import { textToDoc } from './draft';
import { saveDraft, useDraftStore } from './draft-store';

type Options = {
  draftKey: string | undefined;
  editor: Editor | null;
  files: FileUIPart[];
  restoreFiles: (files: FileUIPart[]) => void;
};

/** Restores this composer's saved draft once, then saves every change to it. */
export function useDraft({ draftKey, editor, files, restoreFiles }: Options) {
  const hydrated = useHydrated(useDraftStore);
  const restored = useRef(false);
  const latestFiles = useRef(files);
  latestFiles.current = files;

  useEffect(() => {
    if (!draftKey || !editor || !hydrated || restored.current) return;
    restored.current = true;
    const draft = useDraftStore.getState().drafts[draftKey];
    // Whatever was typed before the saved draft arrived wins; it is newer.
    if (!draft || !editor.isEmpty || latestFiles.current.length > 0) return;
    if (draft.text) editor.commands.setContent(textToDoc(draft.text));
    if (draft.files.length > 0) restoreFiles(draft.files);
  }, [draftKey, editor, hydrated, restoreFiles]);

  useEffect(() => {
    if (!draftKey || !editor) return;
    const save = () => {
      if (!restored.current) return;
      saveDraft(draftKey, { text: editor.getText({ blockSeparator: '\n' }).trim(), files: latestFiles.current });
    };
    editor.on('update', save);
    return () => {
      editor.off('update', save);
    };
  }, [draftKey, editor]);

  useEffect(() => {
    if (!draftKey || !editor || !restored.current) return;
    saveDraft(draftKey, { text: editor.getText({ blockSeparator: '\n' }).trim(), files });
  }, [draftKey, editor, files]);
}
