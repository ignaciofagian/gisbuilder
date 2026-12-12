import { describe, expect, it } from 'vitest';
import {
  PREVIEW_CHANNEL,
  parseBuilderMessage,
  parsePreviewMessage,
  previewMessage,
  type BuilderToPreviewMessage,
  type PreviewToBuilderMessage,
} from './protocol.ts';

describe('preview protocol', () => {
  it('tags outgoing messages with the channel', () => {
    const message = previewMessage<BuilderToPreviewMessage>({ type: 'widget/open', widgetId: 'legend' });
    expect(message).toEqual({ channel: PREVIEW_CHANNEL, type: 'widget/open', widgetId: 'legend' });
  });

  it('round-trips valid messages', () => {
    const sent = previewMessage<BuilderToPreviewMessage>({
      type: 'config/set',
      revision: 3,
      mapRevision: 1,
      config: { a: 1 },
    });
    expect(parseBuilderMessage(structuredClone(sent))).toEqual(sent);

    const reply = previewMessage<PreviewToBuilderMessage>({
      type: 'config/applied',
      revision: 3,
      issues: [],
    });
    expect(parsePreviewMessage(structuredClone(reply))).toEqual(reply);
  });

  it('ignores unrelated or malformed messages', () => {
    expect(parseBuilderMessage({ type: 'widget/open', widgetId: 'x' })).toBeNull();
    expect(parseBuilderMessage({ channel: PREVIEW_CHANNEL, type: 'unknown' })).toBeNull();
    expect(parsePreviewMessage('webpackHotUpdate')).toBeNull();
    expect(parsePreviewMessage({ channel: PREVIEW_CHANNEL, type: 'ready' })).toBeNull();
  });
});
