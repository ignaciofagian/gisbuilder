import type { WidgetDefinition } from './types';

/** Catalog of widget types available to app configs. */
export class WidgetRegistry {
  private readonly definitions = new Map<string, WidgetDefinition>();

  register<TConfig>(definition: WidgetDefinition<TConfig>): this {
    if (this.definitions.has(definition.type)) {
      throw new Error(`Widget type "${definition.type}" is already registered`);
    }
    this.definitions.set(definition.type, definition as unknown as WidgetDefinition);
    return this;
  }

  get(type: string): WidgetDefinition | undefined {
    return this.definitions.get(type);
  }

  list(): WidgetDefinition[] {
    return [...this.definitions.values()];
  }
}
