import DOMPurify from 'dompurify';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';

let hooksInstalled = false;

function installHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;
  // External links open in a new tab without giving the target access to this window.
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

/** Renders untrusted HTML (app descriptions, popup templates) after sanitizing it. */
export function SafeHtml({ html, className }: { html: string; className?: string }) {
  const sanitized = useMemo(() => {
    installHooks();
    return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  }, [html]);

  return (
    <div
      className={cn(
        'text-sm leading-relaxed break-words [&_a]:text-primary [&_a]:underline [&_img]:h-auto [&_img]:max-w-full [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:font-semibold [&_table]:w-full',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  );
}
