/** A map view, as restored by `easeTo`. */
export interface View {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

/** Browser-like back/forward history of map views. */
export class ViewHistory {
  private views: View[] = [];
  private index = -1;
  private readonly size: number;

  constructor(size: number) {
    this.size = size;
  }

  /** Records a view the user moved to; drops any "forward" views. */
  push(view: View): void {
    const current = this.views[this.index];
    if (current && sameView(current, view)) return;
    this.views = [...this.views.slice(0, this.index + 1), view].slice(-this.size);
    this.index = this.views.length - 1;
  }

  get canGoBack(): boolean {
    return this.index > 0;
  }

  get canGoForward(): boolean {
    return this.index < this.views.length - 1;
  }

  back(): View | undefined {
    if (!this.canGoBack) return undefined;
    this.index -= 1;
    return this.views[this.index];
  }

  forward(): View | undefined {
    if (!this.canGoForward) return undefined;
    this.index += 1;
    return this.views[this.index];
  }
}

function sameView(a: View, b: View): boolean {
  return (
    Math.abs(a.zoom - b.zoom) < 1e-6 &&
    Math.abs(a.center[0] - b.center[0]) < 1e-9 &&
    Math.abs(a.center[1] - b.center[1]) < 1e-9 &&
    a.bearing === b.bearing &&
    a.pitch === b.pitch
  );
}
