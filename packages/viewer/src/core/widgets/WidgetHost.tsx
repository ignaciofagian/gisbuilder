import { LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { useCoreTranslation, WidgetTranslationScope } from '../i18n/react';
import type { ResolvedWidget } from './resolve';
import { WidgetVisibilityContext } from './visibility';

interface WidgetErrorBoundaryProps {
  widgetId: string;
  children: ReactNode;
}

interface WidgetErrorBoundaryState {
  error: Error | null;
}

/** Keeps a crashing widget from taking down the rest of the app. */
class WidgetErrorBoundary extends Component<WidgetErrorBoundaryProps, WidgetErrorBoundaryState> {
  override state: WidgetErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): WidgetErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`Widget "${this.props.widgetId}" crashed`, error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error) return <WidgetError message={this.state.error.message} />;
    return this.props.children;
  }
}

export function WidgetError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/40 bg-background p-2 text-xs text-destructive"
    >
      <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

function WidgetFallback() {
  const { t } = useCoreTranslation();
  return (
    <div className="flex items-center justify-center p-4 text-muted-foreground">
      <LoaderCircleIcon className="size-4 animate-spin" aria-label={t('widgetHost.loading')} />
    </div>
  );
}

/**
 * Renders one widget instance with error isolation and lazy-loading support.
 * The widget's translations load inside the same Suspense boundary as its code.
 * `visible` tells the widget whether its container shows it (see `useWidgetVisible`).
 */
export function WidgetHost({ widget, visible = true }: { widget: ResolvedWidget; visible?: boolean }) {
  const { t } = useCoreTranslation();
  if (widget.status === 'error') {
    return <WidgetError message={t('widgetHost.error', { title: widget.title, message: widget.error })} />;
  }
  const { definition, instance, config } = widget;
  const WidgetComponent = definition.component;
  return (
    <WidgetVisibilityContext value={visible}>
      <WidgetErrorBoundary widgetId={instance.id}>
        <Suspense fallback={<WidgetFallback />}>
          <WidgetTranslationScope type={definition.type} messages={definition.messages}>
            <WidgetComponent config={config} instance={instance} />
          </WidgetTranslationScope>
        </Suspense>
      </WidgetErrorBoundary>
    </WidgetVisibilityContext>
  );
}
