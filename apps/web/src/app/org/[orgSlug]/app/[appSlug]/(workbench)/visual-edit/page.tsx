import type { Metadata } from 'next';
import { VisualEditorPanel } from '@/features/visual-editor/visual-editor-panel';

export const metadata: Metadata = { title: 'Visual Editor' };

export default function VisualEditPage() {
  return <VisualEditorPanel />;
}
