import type { PrintFormat } from '@ignaciofagian/gisbuilder-config';
import { DownloadIcon, FileImageIcon, FileTextIcon, XIcon } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useWidgetTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';

export interface PrintOutput {
  id: string;
  title: string;
  fileName: string;
  /** Object URL of the generated file. */
  url: string;
  size: number;
  format: PrintFormat;
  details: string;
}

function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
}

/** Generated files, newest first. The newest one is downloaded right away. */
export function PrintResults({
  outputs,
  onRemove,
}: {
  outputs: readonly PrintOutput[];
  onRemove: (id: string) => void;
}) {
  const { t, locale } = useWidgetTranslation();
  const headingId = useId();
  const latest = outputs[0];
  const downloaded = useRef(new Set<string>());
  const urls = useRef<readonly PrintOutput[]>(outputs);
  useEffect(() => {
    urls.current = outputs;
  }, [outputs]);

  // Start the download of a new file automatically; the list keeps a link to download it again.
  useEffect(() => {
    if (!latest || downloaded.current.has(latest.id)) return;
    downloaded.current.add(latest.id);
    const link = document.createElement('a');
    link.href = latest.url;
    link.download = latest.fileName;
    link.click();
  }, [latest]);

  // Release the files when the widget unmounts.
  useEffect(() => () => urls.current.forEach((output) => URL.revokeObjectURL(output.url)), []);

  if (outputs.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t('results.heading')}
      </h3>
      <ul className="space-y-1.5">
        {outputs.map((output, index) => {
          const Icon = output.format === 'pdf' ? FileTextIcon : FileImageIcon;
          return (
            <li
              key={output.id}
              className={cn(
                'flex items-center gap-3 rounded-lg border bg-card px-2.5 py-2 text-card-foreground',
                index === 0 && 'border-primary/40',
              )}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{output.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {output.details} · {formatBytes(output.size, locale)}
                </p>
              </div>
              <Button asChild variant="ghost" size="icon" className="size-7">
                <a
                  href={output.url}
                  download={output.fileName}
                  aria-label={t('results.download', { fileName: output.fileName })}
                >
                  <DownloadIcon />
                </a>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                aria-label={t('results.discard', { fileName: output.fileName })}
                onClick={() => onRemove(output.id)}
              >
                <XIcon />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
