import type { AddDataWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { UploadIcon } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { useWidgetTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import { acceptAttribute, FILE_FORMATS } from './formats';

export interface FileDropZoneProps {
  config: Pick<AddDataWidgetConfig, 'fileFormats' | 'maxFileSizeMb'>;
  busy: boolean;
  onFiles: (files: File[]) => void;
}

/** Click-or-drop target for local files. */
export function FileDropZone({ config, busy, onFiles }: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const hintId = useId();
  const { t, locale } = useWidgetTranslation();
  const formats = config.fileFormats.map((format) => FILE_FORMATS[format].label).join(' · ');

  const handleDrop = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    // Keep the drop from also reaching the map, which accepts files too.
    event.stopPropagation();
    setDragging(false);
    if (busy) return;
    const files = [...event.dataTransfer.files];
    if (files.length > 0) onFiles(files);
  };

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        aria-describedby={hintId}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'group flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-7 text-center transition-colors',
          'hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          'disabled:pointer-events-none disabled:opacity-60',
          dragging && 'border-primary bg-primary/5',
        )}
      >
        <span
          className={cn(
            'flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform',
            'group-hover:-translate-y-0.5',
            dragging && '-translate-y-1',
          )}
        >
          <UploadIcon className="size-5" aria-hidden="true" />
        </span>
        <span className="text-sm">
          <span className="font-medium">{t('dropZone.drop')}</span>{' '}
          <span className="text-muted-foreground">{t('dropZone.or')}</span>{' '}
          <span className="font-medium text-primary underline-offset-4 group-hover:underline">
            {t('dropZone.browse')}
          </span>
        </span>
      </button>
      <p id={hintId} className="mt-2 text-center text-xs text-muted-foreground">
        {t('dropZone.hint', { formats, size: config.maxFileSizeMb.toLocaleString(locale) })}
      </p>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={acceptAttribute(config.fileFormats)}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // Reset so that selecting the same file again triggers a change.
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </div>
  );
}
