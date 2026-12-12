import type { LayoutThemeId, ThemeColors } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, MoonIcon, MonitorIcon, SunIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { ColorInput } from '~/components/ColorInput';
import { Field, Section, TabHeader } from '~/components/form';
import { layoutThemeRegistry } from '~/registries';
import { useBuilder, useDocument } from '~/state/store';
import { ThemeThumbnail } from './theme-thumbnails';

/** Ready-made color styles, like WAB's theme "Style" swatches. */
const PRESETS: readonly { name: string; colors: ThemeColors }[] = [
  {
    name: 'Ocean',
    colors: {
      header: '#1e3a5f',
      headerForeground: '#ffffff',
      primary: '#1e3a5f',
      primaryForeground: '#ffffff',
    },
  },
  {
    name: 'Forest',
    colors: {
      header: '#1f5135',
      headerForeground: '#ffffff',
      primary: '#2f7a4f',
      primaryForeground: '#ffffff',
    },
  },
  {
    name: 'Sunset',
    colors: {
      header: '#9a3412',
      headerForeground: '#ffffff',
      primary: '#c2410c',
      primaryForeground: '#ffffff',
    },
  },
  {
    name: 'Berry',
    colors: {
      header: '#6b21a8',
      headerForeground: '#ffffff',
      primary: '#7e22ce',
      primaryForeground: '#ffffff',
    },
  },
  {
    name: 'Graphite',
    colors: {
      header: '#262626',
      headerForeground: '#fafafa',
      primary: '#404040',
      primaryForeground: '#fafafa',
    },
  },
  {
    name: 'Sky',
    colors: {
      header: '#e0f2fe',
      headerForeground: '#0c4a6e',
      primary: '#0369a1',
      primaryForeground: '#ffffff',
    },
  },
];

const DEFAULT_HEADER = '#262626';
const DEFAULT_PRIMARY = '#262626';
const THEMES_WITH_HEADER: readonly LayoutThemeId[] = ['foldable', 'jewelry-box', 'tab'];
const THEMES_WITH_SIDE: readonly LayoutThemeId[] = ['foldable', 'jewelry-box', 'tab'];

/** A color swatch (native picker) plus a text box that accepts any CSS color. */
export function ThemeTab() {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const layout = document.layout ?? {};
  const theme = document.theme ?? {};
  const colors = theme.colors ?? {};
  const layoutTheme: LayoutThemeId = layout.theme ?? 'foldable';

  const setLayout = (patch: Partial<NonNullable<typeof document.layout>>, key?: string): void =>
    update((doc) => ({ ...doc, layout: { ...doc.layout, ...patch } }), key);
  const setTheme = (patch: Partial<NonNullable<typeof document.theme>>, key?: string): void =>
    update((doc) => ({ ...doc, theme: { ...doc.theme, ...patch } }), key);
  const setColor = (token: keyof ThemeColors, value: string | undefined): void =>
    update((doc) => {
      const next = { ...doc.theme?.colors, [token]: value };
      if (value === undefined) delete next[token];
      return { ...doc, theme: { ...doc.theme, colors: next } };
    }, `theme.colors.${token}`);

  const activePreset = PRESETS.find((preset) =>
    (Object.keys(preset.colors) as (keyof ThemeColors)[]).every(
      (token) => colors[token] === preset.colors[token],
    ),
  );

  return (
    <>
      <TabHeader
        title="Theme"
        description="Choose how your app is laid out and what it looks like. The preview updates as you click."
      />

      <Section title="Layout" description="Where the title, the widget buttons and the panels go.">
        <div role="radiogroup" aria-label="Layout" className="space-y-1.5">
          {layoutThemeRegistry.list().map((option) => {
            const selected = option.id === layoutTheme;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setLayout({ theme: option.id })}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border p-1.5 pr-3 text-left outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  selected
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : 'hover:border-primary/40 hover:bg-accent/50',
                )}
              >
                <span className="w-20 shrink-0 overflow-hidden rounded-md border">
                  <ThemeThumbnail
                    id={option.id}
                    header={colors.header ?? DEFAULT_HEADER}
                    accent={colors.primary ?? DEFAULT_PRIMARY}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{option.title}</span>
                  <span className="line-clamp-2 block text-xs text-muted-foreground">
                    {option.description}
                  </span>
                  {option.wabTheme && (
                    <span className="mt-0.5 block text-[11px] text-muted-foreground/80">
                      Similar to Web AppBuilder’s {option.wabTheme}
                    </span>
                  )}
                </span>
                {selected && <CheckIcon className="size-4 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Colors" description="Start from a style, then fine-tune any color.">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              aria-pressed={preset === activePreset}
              onClick={() =>
                update((doc) => ({ ...doc, theme: { ...doc.theme, colors: { ...preset.colors } } }))
              }
              className={cn(
                'flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs font-medium outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/50',
                preset === activePreset ? 'border-primary bg-primary/5' : 'hover:bg-accent',
              )}
            >
              <span className="flex overflow-hidden rounded-full border">
                <span className="size-5" style={{ background: preset.colors.header }} />
                <span className="size-5" style={{ background: preset.colors.primary }} />
              </span>
              {preset.name}
            </button>
          ))}
        </div>
        <div className="grid gap-3">
          <Field label="Header">
            {(id) => (
              <ColorInput
                id={id}
                value={colors.header}
                fallback={DEFAULT_HEADER}
                onChange={(value) => setColor('header', value)}
              />
            )}
          </Field>
          <Field label="Header text">
            {(id) => (
              <ColorInput
                id={id}
                value={colors.headerForeground}
                fallback="#ffffff"
                onChange={(value) => setColor('headerForeground', value)}
              />
            )}
          </Field>
          <Field label="Buttons and highlights" hint="Used for active buttons, links and selected items.">
            {(id) => (
              <ColorInput
                id={id}
                value={colors.primary}
                fallback={DEFAULT_PRIMARY}
                onChange={(value) => setColor('primary', value)}
              />
            )}
          </Field>
        </div>
        {Object.keys(colors).length > 0 && (
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setTheme({ colors: {} })}>
            Reset to default colors
          </Button>
        )}
      </Section>

      <Section title="Appearance">
        <Field label="Mode" inline>
          {(id) => (
            <ToggleGroup
              id={id}
              type="single"
              variant="outline"
              size="sm"
              value={theme.mode ?? 'light'}
              onValueChange={(value) => value && setTheme({ mode: value as 'light' | 'dark' | 'system' })}
            >
              <ToggleGroupItem value="light" className="gap-1.5 px-2.5">
                <SunIcon /> Light
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" className="gap-1.5 px-2.5">
                <MoonIcon /> Dark
              </ToggleGroupItem>
              <ToggleGroupItem value="system" className="gap-1.5 px-2.5">
                <MonitorIcon /> Auto
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </Field>
        <Field label={`Rounded corners · ${(theme.radius ?? 0.625).toFixed(2)}`}>
          {(id) => (
            <Slider
              id={id}
              min={0}
              max={1.5}
              step={0.125}
              value={[theme.radius ?? 0.625]}
              onValueChange={([value]) => setTheme({ radius: value }, 'theme.radius')}
            />
          )}
        </Field>
      </Section>

      <Section title="Panels">
        {THEMES_WITH_HEADER.includes(layoutTheme) && (
          <Field label="Show the header" inline>
            {(id) => (
              <Switch
                id={id}
                checked={layout.header ?? true}
                onCheckedChange={(header) => setLayout({ header })}
              />
            )}
          </Field>
        )}
        {THEMES_WITH_SIDE.includes(layoutTheme) && (
          <Field label="Panel side" inline>
            {(id) => (
              <ToggleGroup
                id={id}
                type="single"
                variant="outline"
                size="sm"
                value={layout.panelSide ?? layoutThemeRegistry.get(layoutTheme)?.defaultPanelSide ?? 'left'}
                onValueChange={(value) => value && setLayout({ panelSide: value as 'left' | 'right' })}
              >
                <ToggleGroupItem value="left" className="px-3">
                  Left
                </ToggleGroupItem>
                <ToggleGroupItem value="right" className="px-3">
                  Right
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          </Field>
        )}
        <Field label={`Panel width · ${layout.panelWidth ?? 360}px`}>
          {(id) => (
            <Slider
              id={id}
              min={240}
              max={720}
              step={10}
              value={[layout.panelWidth ?? 360]}
              onValueChange={([value]) => setLayout({ panelWidth: value }, 'layout.panelWidth')}
            />
          )}
        </Field>
        <Field
          label={`Bottom drawer height · ${layout.dockHeight ?? 280}px`}
          hint="Used by table widgets such as the attribute table."
        >
          {(id) => (
            <Slider
              id={id}
              min={120}
              max={800}
              step={10}
              value={[layout.dockHeight ?? 280]}
              onValueChange={([value]) => setLayout({ dockHeight: value }, 'layout.dockHeight')}
            />
          )}
        </Field>
      </Section>
    </>
  );
}
