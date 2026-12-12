import type {
  PageOrientation,
  PaperSize,
  PrintFormat,
  PrintWidgetConfig,
} from '@ignaciofagian/gisbuilder-config';
import { PrinterIcon, RectangleHorizontalIcon, RectangleVerticalIcon, XIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAppConfig, useLayers, useMap, useViewerStore } from '@/core/context';
import { useWidgetTranslation, type Translate } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage, isAbortError } from '@/lib/async';
import type { PrintLegendEntry } from './build-pdf';
import { runPrintJob, type PrintProgress } from './print-job';
import { PrintResults, type PrintOutput } from './PrintResults';

const FORMAT_LABELS: Record<PrintFormat, string> = { pdf: 'PDF', png: 'PNG' };

/** Translation keys of the paper names. */
const PAPER_LABEL_KEYS: Record<PaperSize, string> = {
  a4: 'paper.a4',
  letter: 'paper.letter',
  a3: 'paper.a3',
};

/** Translation keys of the orientation names. */
const ORIENTATION_LABEL_KEYS: Record<PageOrientation, string> = {
  landscape: 'orientation.landscape',
  portrait: 'orientation.portrait',
};

function dpiLabel(dpi: number, t: Translate): string {
  if (dpi <= 96) return t('dpi.draft', { dpi });
  if (dpi >= 300) return t('dpi.highQuality', { dpi });
  return t('dpi.plain', { dpi });
}

/** Legends of the visible layers, top-most first, as they appear in the legend widget. */
function useVisibleLegend(): PrintLegendEntry[] {
  const layers = useLayers();
  const states = useViewerStore((state) => state.layers);
  return useMemo(
    () =>
      [...layers]
        .reverse()
        .filter((layer) => layer.listed && states[layer.id]?.visible && (layer.legend?.items.length ?? 0) > 0)
        .map((layer) => ({
          title: layer.legend?.title ? `${layer.title} · ${layer.legend.title}` : layer.title,
          items: layer.legend?.items ?? [],
        })),
    [layers, states],
  );
}

export default function PrintWidget({ config }: WidgetProps<PrintWidgetConfig>) {
  const map = useMap();
  const app = useAppConfig().app;
  const { t, locale } = useWidgetTranslation();
  const legend = useVisibleLegend();
  const ids = { title: useId(), paper: useId(), dpi: useId() };

  const [title, setTitle] = useState(config.defaultTitle ?? app.title);
  const [paper, setPaper] = useState<PaperSize>(config.defaultPaperSize ?? config.paperSizes[0] ?? 'a4');
  const [orientation, setOrientation] = useState<PageOrientation>(config.defaultOrientation);
  const [dpi, setDpi] = useState(
    config.defaultDpi ?? (config.dpiOptions.includes(150) ? 150 : (config.dpiOptions[0] ?? 150)),
  );
  const [format, setFormat] = useState<PrintFormat>(config.defaultFormat ?? config.formats[0] ?? 'pdf');
  const [includeLegend, setIncludeLegend] = useState(config.includeLegend);
  const [includeScale, setIncludeScale] = useState(config.includeScale);
  const [includeAttribution, setIncludeAttribution] = useState(config.includeAttribution);

  const [progress, setProgress] = useState<PrintProgress | null>(null);
  const [outputs, setOutputs] = useState<PrintOutput[]>([]);
  const jobRef = useRef<AbortController | null>(null);

  // Cancel a running job when the widget goes away.
  useEffect(() => () => jobRef.current?.abort(), []);

  const print = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (jobRef.current) return;
    const job = new AbortController();
    jobRef.current = job;
    setProgress({ stage: 'rendering', fraction: 0 });
    try {
      const result = await runPrintJob(
        map,
        {
          title,
          paper,
          orientation,
          dpi,
          format,
          includeLegend,
          includeScale,
          includeAttribution,
          legend,
          locale,
          t,
        },
        setProgress,
        job.signal,
      );
      setOutputs((current) => [
        {
          id: crypto.randomUUID(),
          title: title || t('untitledMap'),
          fileName: result.fileName,
          url: URL.createObjectURL(result.blob),
          size: result.blob.size,
          format,
          details: t('output.details', {
            paper: t(PAPER_LABEL_KEYS[paper]),
            orientation: t(ORIENTATION_LABEL_KEYS[orientation]),
            dpi: result.dpi,
          }),
        },
        ...current,
      ]);
      if (result.dpi < dpi) {
        toast.warning(t('toasts.resolutionLowered'), {
          description: t('toasts.resolutionLoweredDescription', { dpi: result.dpi }),
        });
      }
    } catch (error) {
      if (!isAbortError(error)) toast.error(t('toasts.printFailed'), { description: errorMessage(error) });
    } finally {
      jobRef.current = null;
      setProgress(null);
    }
  };

  const busy = progress !== null;
  const pdfOnly = format !== 'pdf';

  return (
    <div className="space-y-6">
      <form className="space-y-5" onSubmit={(event) => void print(event)} aria-busy={busy}>
        <Field label={t('form.title')} htmlFor={ids.title}>
          <Input
            id={ids.title}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            disabled={busy}
          />
        </Field>

        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label={t('form.paper')} htmlFor={ids.paper}>
            <Select value={paper} onValueChange={(value) => setPaper(value as PaperSize)} disabled={busy}>
              <SelectTrigger id={ids.paper} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {config.paperSizes.map((size) => (
                  <SelectItem key={size} value={size}>
                    {t(PAPER_LABEL_KEYS[size])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label={t('orientation.label')}
            value={orientation}
            onValueChange={(value) => value && setOrientation(value as PageOrientation)}
            disabled={busy}
          >
            <ToggleGroupItem value="landscape" aria-label={t('orientation.landscape')}>
              <RectangleHorizontalIcon />
            </ToggleGroupItem>
            <ToggleGroupItem value="portrait" aria-label={t('orientation.portrait')}>
              <RectangleVerticalIcon />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label={t('form.resolution')} htmlFor={ids.dpi}>
            <Select value={String(dpi)} onValueChange={(value) => setDpi(Number(value))} disabled={busy}>
              <SelectTrigger id={ids.dpi} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {config.dpiOptions.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {dpiLabel(option, t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {config.formats.length > 1 && (
            <ToggleGroup
              type="single"
              variant="outline"
              aria-label={t('form.format')}
              value={format}
              onValueChange={(value) => value && setFormat(value as PrintFormat)}
              disabled={busy}
            >
              {config.formats.map((option) => (
                <ToggleGroupItem key={option} value={option} className="px-3 text-xs font-semibold">
                  {FORMAT_LABELS[option]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>

        <fieldset className="space-y-3 rounded-xl border p-3" disabled={busy || pdfOnly}>
          <legend className="px-1 text-xs font-medium text-muted-foreground">
            {pdfOnly ? t('form.pageElementsPdfOnly') : t('form.pageElements')}
          </legend>
          <SwitchRow
            label={t('form.legend')}
            checked={includeLegend}
            onChange={setIncludeLegend}
            hint={legend.length === 0 ? t('form.noLegend') : undefined}
          />
          <SwitchRow label={t('form.scaleBar')} checked={includeScale} onChange={setIncludeScale} />
          <SwitchRow
            label={t('form.attribution')}
            checked={includeAttribution}
            onChange={setIncludeAttribution}
          />
        </fieldset>

        {busy ? (
          <div className="space-y-2" role="status" aria-live="polite">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {progress.stage === 'rendering' ? t('progress.rendering') : t('progress.composing')}
              </span>
              <span className="tabular-nums">{Math.round(progress.fraction * 100)}%</span>
            </div>
            <Progress value={progress.fraction * 100} aria-label={t('progress.label')} />
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => jobRef.current?.abort()}
            >
              <XIcon /> {t('cancel')}
            </Button>
          </div>
        ) : (
          <Button type="submit" className="w-full">
            <PrinterIcon /> {t('print', { format: FORMAT_LABELS[format] })}
          </Button>
        )}
      </form>

      <PrintResults
        outputs={outputs}
        onRemove={(id) =>
          setOutputs((current) => {
            const removed = current.find((output) => output.id === id);
            if (removed) URL.revokeObjectURL(removed.url);
            return current.filter((output) => output.id !== id);
          })
        }
      />
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function SwitchRow({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  hint?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
