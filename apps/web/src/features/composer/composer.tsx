'use client';

import { EditorContent } from '@tiptap/react';
import type { FileUIPart } from 'ai';
import { ImagePlus, Mic } from 'lucide-react';
import { useRef } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import { AttachmentStrip } from './attachment-strip';
import { type ComposerMode, ModeMenu } from './mode-menu';
import { SendButton } from './send-button';
import { useAttachments } from './use-attachments';
import { useComposerEditor } from './use-composer-editor';
import { useDictation } from './use-dictation';
import { useDraft } from './use-draft';

type Props = {
  placeholder: string;
  busy: boolean;
  mode: ComposerMode;
  onMode: (mode: ComposerMode) => void;
  onSend: (text: string, files: FileUIPart[]) => void;
  onStop?: () => void;
  autoFocus?: boolean;
  className?: string;
  /** Names where this composer's unsent draft is kept on the device; without it nothing is saved. */
  draftKey?: string;
};

export function Composer({ placeholder, busy, mode, onMode, onSend, onStop, autoFocus, className, draftKey }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const attachments = useAttachments();
  const editor = useComposerEditor({ placeholder, autoFocus, onSubmit: send });
  useDraft({ draftKey, editor, files: attachments.files, restoreFiles: attachments.restore });
  const dictation = useDictation((text) => editor?.chain().focus().insertContent(`${text} `).run());
  const canSend = Boolean(editor && !editor.isEmpty) || attachments.files.length > 0;

  function send() {
    const text = editor?.getText({ blockSeparator: '\n' }).trim() ?? '';
    if (!text && attachments.files.length === 0) return;
    onSend(text, attachments.files);
    editor?.commands.clearContent(true);
    attachments.clear();
  }

  return (
    <div className={cn('rounded-lg glass p-1.5 transition-colors focus-within:border-ring', className)}>
      <AttachmentStrip files={attachments.files} onRemove={attachments.remove} />
      <EditorContent editor={editor} />
      {attachments.error && <p className="px-1.5 text-xs text-warning">{attachments.error}</p>}
      <div className="mt-1 flex items-center gap-0.5">
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => attachments.add(event.target.files)}
        />
        <IconButton label="Add images" onClick={() => picker.current?.click()}>
          <ImagePlus />
        </IconButton>
        <ModeMenu mode={mode} onMode={onMode} />
        <span className="flex-1" />
        {dictation.supported && (
          <IconButton
            label={dictation.listening ? 'Stop dictation' : 'Dictate'}
            active={dictation.listening}
            onClick={dictation.toggle}
          >
            <Mic className={dictation.listening ? 'text-destructive' : undefined} />
          </IconButton>
        )}
        <SendButton busy={busy} canSend={canSend} onSend={send} onStop={onStop} />
      </div>
    </div>
  );
}
