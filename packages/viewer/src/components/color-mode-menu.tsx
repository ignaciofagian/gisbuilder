import { CheckIcon, MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { COLOR_MODES, type ColorMode } from '@/core/color-mode';
import { cn } from '@/lib/utils';

const ICONS: Record<ColorMode, LucideIcon> = { light: SunIcon, dark: MoonIcon, system: MonitorIcon };

export interface ColorModeMenuProps {
  mode: ColorMode;
  onChange: (mode: ColorMode) => void;
  /** `header` for header-colored chrome, `surface` for background-colored chrome. */
  tone?: 'header' | 'surface';
  /** Accessible name and tooltip of the button. */
  label: string;
  /** Names of the three modes, in the page's language. */
  names: Record<ColorMode, string>;
  className?: string;
}

/** Icon button with a menu to pick the light, dark or system color mode. Shared by the viewer and the builder. */
export function ColorModeMenu({
  mode,
  onChange,
  tone = 'header',
  label,
  names,
  className,
}: ColorModeMenuProps) {
  const Icon = ICONS[mode];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          className={cn(
            'size-9 shrink-0',
            tone === 'header' &&
              'text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground',
            className,
          )}
        >
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {COLOR_MODES.map((option) => {
          const OptionIcon = ICONS[option];
          return (
            <DropdownMenuItem key={option} onSelect={() => onChange(option)}>
              <OptionIcon />
              <span className="flex-1">{names[option]}</span>
              {option === mode && <CheckIcon className="text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
