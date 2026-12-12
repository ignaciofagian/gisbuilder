import type { LayerSourceType } from '@ignaciofagian/gisbuilder-config';
import type { LayerAdapter } from './types';

export class LayerAdapterRegistry {
  private readonly adapters = new Map<LayerSourceType, LayerAdapter>();

  register<T extends LayerSourceType>(adapter: LayerAdapter<T>): this {
    this.adapters.set(adapter.type, adapter as unknown as LayerAdapter);
    return this;
  }

  get<T extends LayerSourceType>(type: T): LayerAdapter<T> | undefined {
    return this.adapters.get(type) as LayerAdapter<T> | undefined;
  }
}
