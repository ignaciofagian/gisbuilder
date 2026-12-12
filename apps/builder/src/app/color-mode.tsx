import { useEffect } from 'react';
import { ColorModeMenu } from '@/components/color-mode-menu';
import { applyColorMode, colorModeChoice, useColorModeChoice, type ColorMode } from '@/core/color-mode';

/**
 * The builder's own color mode, kept in the browser. It only changes the
 * builder: the preview shows the mode set in the app being edited.
 */
const builderColorMode = colorModeChoice('gisbuilder-builder:color-mode');

const NAMES: Record<ColorMode, string> = { light: 'Light', dark: 'Dark', system: 'System' };

function useBuilderColorMode(): ColorMode {
  return useColorModeChoice(builderColorMode) ?? 'system';
}

/** Applies the builder's color mode to the page. */
export function useApplyBuilderColorMode(): void {
  const mode = useBuilderColorMode();
  useEffect(() => applyColorMode(mode), [mode]);
}

export function BuilderColorModeMenu() {
  return (
    <ColorModeMenu
      mode={useBuilderColorMode()}
      onChange={builderColorMode.set}
      tone="surface"
      label="Color mode"
      names={NAMES}
      className="size-8"
    />
  );
}
