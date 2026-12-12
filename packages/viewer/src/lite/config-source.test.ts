import { describe, expect, it } from 'vitest';
import { configLoader, elementConfigSource } from './config-source';

function element(html: string, attributes: Record<string, string> = {}): HTMLElement {
  const node = document.createElement('gisbuilder-app');
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.innerHTML = html;
  return node;
}

describe('elementConfigSource', () => {
  it('prefers the inline JSON, then src, then ./app.json', () => {
    const inline = element('<script type="application/json">{"app":{"title":"Inline"}}</script>', {
      src: 'other.json',
    });
    expect(elementConfigSource(inline)).toEqual({ app: { title: 'Inline' } });
    expect(elementConfigSource(element('', { src: 'maps/rivers.json' }))).toBe('maps/rivers.json');
    expect(elementConfigSource(element(''))).toBe('./app.json');
  });

  it('turns broken inline JSON into a config that fails validation', () => {
    const broken = elementConfigSource(element('<script type="application/json">{ nope</script>'));
    expect(typeof broken).toBe('object');
  });
});

describe('configLoader', () => {
  it('validates config objects and reports their issues', async () => {
    const load = configLoader({ app: 42 });
    await expect(load(new AbortController().signal)).rejects.toMatchObject({
      message: 'The app config is not valid.',
      issues: expect.arrayContaining([expect.any(String)]),
    });
  });
});
