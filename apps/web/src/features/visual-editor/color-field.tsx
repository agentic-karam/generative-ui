import { isTransparent, rgbToHex } from './css-values';
import { Field } from './field';

type Props = { label: string; value: string; onChange: (value: string) => void };

export function ColorField({ label, value, onChange }: Props) {
  const hex = value.startsWith('#') ? value : rgbToHex(value);
  return (
    <Field label={label}>
      <span className="flex h-7 w-32 items-center gap-2 rounded-md border bg-card px-1.5">
        <input
          type="color"
          value={hex}
          onChange={(event) => onChange(event.target.value)}
          className="size-4 shrink-0 cursor-pointer rounded-sm border-0 bg-transparent p-0"
        />
        <span className="font-mono text-[11px] uppercase">{isTransparent(value) ? 'none' : hex}</span>
      </span>
    </Field>
  );
}
