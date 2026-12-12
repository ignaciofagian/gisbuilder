import { LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import { useCoreTranslation } from '@/core/i18n';

/** Full-page spinner shown while the app (or the builder preview) gets its config. */
export function LoadingScreen({ reason = 'loading' }: { reason?: 'loading' | 'waitingForBuilder' }) {
  const { t } = useCoreTranslation();
  const label = reason === 'loading' ? t('bootstrap.loading') : t('bootstrap.waitingForBuilder');
  return (
    <div className="flex h-full items-center justify-center text-muted-foreground" role="status">
      <LoaderCircleIcon className="size-6 animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Full-page error shown when the app config cannot be loaded or is invalid. */
export function ConfigErrorScreen({ message, issues }: { message: string; issues: readonly string[] }) {
  const { t } = useCoreTranslation();
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div role="alert" className="max-w-xl space-y-3 rounded-lg border p-6 shadow-sm">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <TriangleAlertIcon className="size-5 text-destructive" aria-hidden />
          {t('bootstrap.errorTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">{message}</p>
        {issues.length > 0 && (
          <ul className="max-h-64 list-disc space-y-1 overflow-auto ps-5 font-mono text-xs">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
