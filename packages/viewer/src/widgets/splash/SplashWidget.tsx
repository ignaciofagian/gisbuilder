import type { SplashWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { useId, useState } from 'react';
import { SafeHtml } from '@/components/safe-html';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useAppConfig } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

function storageKey(widgetId: string): string {
  return `gisbuilder:splash-dismissed:${widgetId}`;
}

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export default function SplashWidget({ config, instance }: WidgetProps<SplashWidgetConfig>) {
  const { app } = useAppConfig();
  const { t } = useWidgetTranslation();
  const key = storageKey(instance.id);
  const [open, setOpen] = useState(() => !(config.showOnce && readDismissed(key)));
  const [confirmed, setConfirmed] = useState(false);
  const checkboxId = useId();
  const needsConfirmation = config.confirmationText !== undefined;

  const close = (): void => {
    if (config.showOnce) {
      try {
        window.localStorage.setItem(key, 'true');
      } catch {
        // Storage may be unavailable (private mode); the splash will simply show again.
      }
    }
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && (!needsConfirmation || confirmed)) close();
      }}
    >
      <DialogContent
        showCloseButton={!needsConfirmation}
        className="max-h-[85vh] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{config.title ?? app.title}</DialogTitle>
          <DialogDescription className="sr-only">{t('dialogDescription')}</DialogDescription>
        </DialogHeader>
        <SafeHtml html={config.content} />
        {needsConfirmation && (
          <div className="flex items-start gap-2">
            <Checkbox
              id={checkboxId}
              checked={confirmed}
              onCheckedChange={(value) => setConfirmed(value === true)}
            />
            <Label htmlFor={checkboxId} className="font-normal leading-snug">
              {config.confirmationText}
            </Label>
          </div>
        )}
        <DialogFooter>
          <Button onClick={close} disabled={needsConfirmation && !confirmed}>
            {config.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
