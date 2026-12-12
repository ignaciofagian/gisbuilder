import {
  parsePreviewMessage,
  previewMessage,
  type BuilderToPreviewMessage,
  type PreviewView,
} from '@ignaciofagian/gisbuilder-config/preview';
import { createContext, useContext } from 'react';

type Listener<T> = (value: T) => void;

const VIEW_TIMEOUT_MS = 3000;

/**
 * Talks to the live preview iframe. Messages sent before the preview is ready
 * (or after it reloads) are not lost: the latest config, interaction and
 * highlight are replayed when it reports `ready`.
 */
export class PreviewBridge {
  private target: Window | null = null;
  private ready = false;
  private readonly latest = new Map<BuilderToPreviewMessage['type'], BuilderToPreviewMessage>();
  private readonly pendingViews = new Map<string, Listener<PreviewView>>();
  private readonly clickListeners = new Set<Listener<string>>();
  private readonly appliedListeners = new Set<Listener<readonly string[]>>();
  private nextRequestId = 0;

  /** Connects to the iframe's window (`null` when it unmounts). */
  attach(target: Window | null): void {
    // The iframe's WindowProxy survives navigations: re-attaching it must not drop the ready state.
    if (target === this.target) return;
    this.target = target;
    this.ready = false;
  }

  /** Window `message` handler. Only same-origin messages from the attached iframe are accepted. */
  readonly handleMessage = (event: MessageEvent): void => {
    if (event.origin !== window.location.origin || !this.target || event.source !== this.target) return;
    const message = parsePreviewMessage(event.data);
    if (!message) return;
    switch (message.type) {
      case 'ready':
        this.ready = true;
        this.latest.forEach((latest) => this.post(latest));
        return;
      case 'view':
        this.pendingViews.get(message.requestId)?.(message.view);
        this.pendingViews.delete(message.requestId);
        return;
      case 'widget/clicked':
        this.clickListeners.forEach((listener) => listener(message.widgetId));
        return;
      case 'config/applied':
        this.appliedListeners.forEach((listener) => listener(message.issues));
        return;
    }
  };

  send(message: BuilderToPreviewMessage): void {
    if (
      message.type === 'config/set' ||
      message.type === 'interaction/set' ||
      message.type === 'widget/highlight'
    ) {
      this.latest.set(message.type, message);
    }
    if (this.ready) this.post(message);
  }

  /** The preview's current camera. Rejects if the preview does not answer in time. */
  getView(): Promise<PreviewView> {
    const requestId = String(++this.nextRequestId);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingViews.delete(requestId);
        reject(new Error('The preview is not ready yet. Try again in a moment.'));
      }, VIEW_TIMEOUT_MS);
      this.pendingViews.set(requestId, (view) => {
        clearTimeout(timer);
        resolve(view);
      });
      this.send(previewMessage({ type: 'view/get', requestId }));
    });
  }

  onWidgetClicked(listener: Listener<string>): () => void {
    this.clickListeners.add(listener);
    return () => this.clickListeners.delete(listener);
  }

  /** Called after each config the preview receives, with its validation problems (empty when applied). */
  onConfigApplied(listener: Listener<readonly string[]>): () => void {
    this.appliedListeners.add(listener);
    return () => this.appliedListeners.delete(listener);
  }

  private post(message: BuilderToPreviewMessage): void {
    this.target?.postMessage(message, window.location.origin);
  }
}

export const PreviewBridgeContext = createContext<PreviewBridge | null>(null);

export function usePreviewBridge(): PreviewBridge {
  const bridge = useContext(PreviewBridgeContext);
  if (!bridge) throw new Error('usePreviewBridge must be used inside <PreviewBridgeContext>');
  return bridge;
}
