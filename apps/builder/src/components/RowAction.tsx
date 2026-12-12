import { Trash2Icon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * A small icon button at the end of a list row. Hidden until the row is
 * hovered or the button focused (keyboard), so lists stay calm; `pinned` keeps
 * it visible (e.g. the "hidden" eye).
 */
export function RowAction({
  label,
  tooltip,
  onClick,
  children,
  pinned,
  destructive,
  disabled,
}: {
  label: string;
  tooltip?: string;
  onClick: () => void;
  children: ReactNode;
  pinned?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onClick();
          }}
          className={cn(
            'shrink-0 text-muted-foreground',
            destructive && 'hover:bg-destructive/10 hover:text-destructive',
            !pinned && 'opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100',
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip ?? label}</TooltipContent>
    </Tooltip>
  );
}

export function DeleteRowAction({
  label,
  onDelete,
  disabled,
  tooltip,
}: {
  label: string;
  onDelete: () => void;
  disabled?: boolean;
  tooltip?: string;
}) {
  return (
    <RowAction label={label} tooltip={tooltip} onClick={onDelete} destructive disabled={disabled}>
      <Trash2Icon />
    </RowAction>
  );
}
