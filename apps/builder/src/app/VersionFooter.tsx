import { CopyIcon } from 'lucide-react';
import { toast } from 'sonner';
import { BUILD_INFO } from '~/build-info';
import { useCapabilities } from '~/capabilities';

/**
 * The versions of what is running: builder, viewer, app.json format and, on
 * the self-hosted server, the server. One click copies them, ready to paste
 * into a bug report.
 */
export function VersionFooter() {
  const { serverVersion } = useCapabilities();
  const entries: Array<[label: string, value: string]> = [
    ['Builder', BUILD_INFO.builderVersion],
    ['Viewer', BUILD_INFO.viewerVersion],
    ...(serverVersion ? ([['Server', serverVersion]] as Array<[string, string]>) : []),
    ['app.json format', `v${BUILD_INFO.schemaVersion}`],
    ...(BUILD_INFO.commit ? ([['Build', BUILD_INFO.commit]] as Array<[string, string]>) : []),
  ];
  const text = `GisBuilder — ${entries.map(([label, value]) => `${label} ${value}`).join(', ')}`;

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Versions copied.');
    } catch {
      toast.error('The versions could not be copied.');
    }
  };

  return (
    <footer className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t pt-4 text-xs text-muted-foreground">
      <span className="font-medium text-foreground/80">GisBuilder</span>
      <dl className="contents">
        {entries.map(([label, value]) => (
          <div key={label} className="flex items-center gap-1">
            <dt>{label}</dt>
            <dd className="font-mono text-foreground/80">{value}</dd>
          </div>
        ))}
      </dl>
      <span aria-hidden="true">·</span>
      <span>AGPL-3.0</span>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label="Copy versions"
        title="Copy versions"
        className="rounded-sm p-1 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <CopyIcon className="size-3.5" />
      </button>
    </footer>
  );
}
