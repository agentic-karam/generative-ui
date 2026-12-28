import { Field } from './field';

type Props = { label: string; value: number; max?: number; onChange: (value: number) => void };

export function NumberField({ label, value, max = 200, onChange }: Props) {
  return (
    <Field label={label}>
      <span className="flex h-7 w-32 items-center rounded-md border bg-card px-2">
        <input
          type="number"
          min={0}
          max={max}
          value={value}
          onChange={(event) => onChange(Math.min(max, Math.max(0, Number(event.target.value) || 0)))}
          className="w-full bg-transparent text-xs tabular-nums outline-none"
        />
        <span className="text-[11px] text-muted-foreground">px</span>
      </span>
    </Field>
  );
}
