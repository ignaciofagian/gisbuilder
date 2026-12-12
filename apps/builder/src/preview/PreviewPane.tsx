import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { previewMessage } from '@ignaciofagian/gisbuilder-config/preview';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { useBuilder, useDocument, type Device } from '~/state/store';
import { usePreviewBridge } from './bridge';

const DEVICE_SIZES: Record<Exclude<Device, 'desktop'>, { width: number; height: number; label: string }> = {
  tablet: { width: 768, height: 1024, label: 'Tablet' },
  phone: { width: 390, height: 844, label: 'Phone' },
};

const FRAME_MARGIN = 48;

/**
 * Shortest time between two configs sent to the preview. The preview parses
 * and re-renders the whole app for each one: while someone types, it follows
 * a few times a second instead of on every key, and the field stays responsive.
 */
const PREVIEW_THROTTLE_MS = 250;

/**
 * Tracks whether the map-related parts of the document changed since the last
 * config sent, so the preview only rebuilds the map when it has to.
 */
function useMapRevision(document: AppConfigInput): number {
  const parts = [document.map, document.layers, document.layerGroups];
  const [tracked, setTracked] = useState({ parts, revision: 0 });
  const changed = parts.some((part, index) => part !== tracked.parts[index]);
  // Adjusting state while rendering (instead of in an effect) avoids sending a stale revision.
  if (changed) setTracked({ parts, revision: tracked.revision + 1 });
  return changed ? tracked.revision + 1 : tracked.revision;
}

/** The real viewer in an iframe, inside a device frame, kept in sync with the document. */
/** `selectedWidgetId`: the widget open in the inspector, outlined in the preview. */
export function PreviewPane({ selectedWidgetId: selectedId }: { selectedWidgetId?: string }) {
  const document = useDocument();
  const device = useBuilder((state) => state.device);
  const landscape = useBuilder((state) => state.landscape);
  const interaction = useBuilder((state) => state.interaction);
  const hoveredId = useBuilder((state) => state.hoveredWidgetId);
  const selectedWidgetId = hoveredId ?? selectedId ?? null;
  const bridge = usePreviewBridge();
  // Stable callback ref: an inline one would detach and re-attach the bridge on every render.
  const attachIframe = useCallback(
    (element: HTMLIFrameElement | null) => bridge.attach(element?.contentWindow ?? null),
    [bridge],
  );
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const revision = useRef(0);
  const lastSent = useRef(0);
  const mapRevision = useMapRevision(document);

  useEffect(() => {
    window.addEventListener('message', bridge.handleMessage);
    return () => window.removeEventListener('message', bridge.handleMessage);
  }, [bridge]);

  useEffect(() => {
    const send = (): void => {
      lastSent.current = performance.now();
      bridge.send(
        previewMessage({ type: 'config/set', revision: ++revision.current, mapRevision, config: document }),
      );
    };
    const wait = PREVIEW_THROTTLE_MS - (performance.now() - lastSent.current);
    if (wait <= 0) {
      send();
      return;
    }
    const timer = setTimeout(send, wait);
    return () => clearTimeout(timer);
  }, [bridge, document, mapRevision]);

  useEffect(
    () => bridge.send(previewMessage({ type: 'interaction/set', interaction })),
    [bridge, interaction],
  );
  useEffect(
    () => bridge.send(previewMessage({ type: 'widget/highlight', widgetId: selectedWidgetId })),
    [bridge, selectedWidgetId],
  );

  useEffect(() => {
    const element = areaRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setArea({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const frame = device === 'desktop' ? null : DEVICE_SIZES[device];
  const width = frame ? (landscape ? frame.height : frame.width) : 0;
  const height = frame ? (landscape ? frame.width : frame.height) : 0;
  const scale = frame
    ? Math.min(1, (area.width - FRAME_MARGIN) / (width + 24), (area.height - FRAME_MARGIN) / (height + 24))
    : 1;

  return (
    <div
      ref={areaRef}
      className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-[var(--builder-canvas)]"
    >
      <div
        className={cn(
          'overflow-hidden bg-background',
          frame
            ? 'shrink-0 rounded-[2rem] border-[12px] border-neutral-800 shadow-2xl'
            : 'absolute inset-3 rounded-lg border shadow-sm',
        )}
        style={
          frame
            ? { width: width + 24, height: height + 24, transform: `scale(${Math.max(scale, 0.1)})` }
            : undefined
        }
      >
        <iframe
          ref={attachIframe}
          title="Live preview"
          src="./preview.html?mode=builder"
          className="block h-full w-full border-0"
        />
      </div>
      {frame && (
        <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
          {frame.label} · {width}×{height}
          {scale < 1 && ` · ${Math.round(scale * 100)}%`}
        </p>
      )}
    </div>
  );
}
