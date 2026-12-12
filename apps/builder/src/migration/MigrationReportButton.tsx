import { ClipboardListIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useBuilder } from '~/state/store';
import { MigrationReportView, MigrationSummary } from './MigrationReportView';

/** Top bar button that reopens the migration report of an app imported from Web AppBuilder. */
export function MigrationReportButton() {
  const report = useBuilder((state) => state.migrationReport);
  const [open, setOpen] = useState(false);
  if (!report) return null;
  const pending = report.issues.filter((issue) => issue.level !== 'info').length;

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <ClipboardListIcon />
        Migration report
        {pending > 0 && (
          <span className="rounded-full bg-destructive/10 px-1.5 text-xs font-semibold text-destructive">
            {pending}
          </span>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Migration report</DialogTitle>
            <DialogDescription className="break-all">{report.source}</DialogDescription>
          </DialogHeader>
          <MigrationSummary report={report} />
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <MigrationReportView report={report} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
