import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** Native color picker plus a text box, for hex values and named or rgba() colors. */
export function ColorInput({
  id,
  value,
  fallback,
  onChange,
  compact,
}: {
  id: string;
  value: string | undefined;
  fallback: string;
  onChange: (value: string | undefined) => void;
  compact?: boolean;
}) {
  const isHex = value !== undefined && /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="color"
        aria-label="Pick a color"
        value={isHex ? value : fallback}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'shrink-0 cursor-pointer rounded-md border bg-background p-0.5',
          compact ? 'size-8' : 'size-9 p-1',
        )}
      />
      <Input
        id={id}
        value={value ?? ''}
        placeholder="Default"
        onChange={(event) => onChange(event.target.value || undefined)}
        className={cn(compact && 'h-8 font-mono text-xs')}
      />
    </div>
  );
}
