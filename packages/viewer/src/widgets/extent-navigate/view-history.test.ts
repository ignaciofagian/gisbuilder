import { describe, expect, it } from 'vitest';
import { ViewHistory, type View } from './view-history';

const view = (zoom: number): View => ({ center: [0, 0], zoom, bearing: 0, pitch: 0 });

describe('ViewHistory', () => {
  it('goes back and forward like a browser history', () => {
    const history = new ViewHistory(10);
    history.push(view(1));
    history.push(view(2));
    history.push(view(3));
    expect(history.back()?.zoom).toBe(2);
    expect(history.back()?.zoom).toBe(1);
    expect(history.canGoBack).toBe(false);
    expect(history.forward()?.zoom).toBe(2);
    history.push(view(5));
    expect(history.canGoForward).toBe(false);
    expect(history.back()?.zoom).toBe(2);
  });

  it('ignores repeated views and keeps the newest ones', () => {
    const history = new ViewHistory(2);
    history.push(view(1));
    history.push(view(1));
    history.push(view(2));
    history.push(view(3));
    expect(history.back()?.zoom).toBe(2);
    expect(history.canGoBack).toBe(false);
  });
});
