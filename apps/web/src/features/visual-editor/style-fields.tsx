'use client';

import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { ColorField } from './color-field';
import { px } from './css-values';
import { Field } from './field';
import { NumberField } from './number-field';
import type { VisualEdits } from './use-visual-edits';

const ALIGN = [
  { value: 'left' as const, label: <AlignLeft aria-label="Left" /> },
  { value: 'center' as const, label: <AlignCenter aria-label="Centre" /> },
  { value: 'right' as const, label: <AlignRight aria-label="Right" /> },
];
const WEIGHTS = ['400', '500', '600', '700'];
const SIDES = ['top', 'right', 'bottom', 'left'];

const allSides = (property: string, value: number) =>
  Object.fromEntries(SIDES.map((side) => [`${property}-${side}`, `${value}px`]));

type Props = { edits: VisualEdits; styles: Record<string, string> };

/** `styles` is the computed style at selection overlaid with what the owner changed since. */
export function StyleFields({ edits, styles }: Props) {
  const set = (property: string, value: string) => edits.change({ styles: { [property]: value } });
  const align = styles['text-align'] === 'center' || styles['text-align'] === 'right' ? styles['text-align'] : 'left';

  return (
    <div className="flex flex-col gap-2.5">
      <ColorField label="Text colour" value={styles.color ?? '#000000'} onChange={(value) => set('color', value)} />
      <ColorField
        label="Background"
        value={styles['background-color'] ?? '#ffffff'}
        onChange={(value) => set('background-color', value)}
      />
      <NumberField
        label="Font size"
        value={px(styles['font-size'])}
        max={120}
        onChange={(value) => set('font-size', `${value}px`)}
      />
      <Field label="Weight">
        <select
          value={WEIGHTS.includes(styles['font-weight'] ?? '') ? styles['font-weight'] : '400'}
          onChange={(event) => set('font-weight', event.target.value)}
          className="h-7 w-32 rounded-md border bg-card px-1.5 text-xs"
        >
          {WEIGHTS.map((weight) => (
            <option key={weight}>{weight}</option>
          ))}
        </select>
      </Field>
      <Field label="Align">
        <Segmented
          label="Text alignment"
          className="w-32"
          value={align}
          options={ALIGN}
          onChange={(value) => set('text-align', value)}
        />
      </Field>
      <NumberField
        label="Padding"
        value={px(styles['padding-top'])}
        onChange={(value) => edits.change({ styles: allSides('padding', value) })}
      />
      <NumberField
        label="Margin"
        value={px(styles['margin-top'])}
        onChange={(value) => edits.change({ styles: allSides('margin', value) })}
      />
      <NumberField
        label="Corner radius"
        value={px(styles['border-radius'])}
        max={100}
        onChange={(value) => set('border-radius', `${value}px`)}
      />
    </div>
  );
}
