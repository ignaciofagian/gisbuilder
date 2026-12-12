import {
  DownloadIcon,
  ExternalLinkIcon,
  CloudAlertIcon,
  CloudCheckIcon,
  FolderOpenIcon,
  GlobeIcon,
  LoaderCircleIcon,
  MonitorIcon,
  Redo2Icon,
  RotateCwIcon,
  SmartphoneIcon,
  TabletIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { downloadApp } from '~/state/persistence';
import { useBuilder, useDocument, type Device } from '~/state/store';
import { describePath } from '~/state/validation';
import { MigrationReportButton } from '~/migration/MigrationReportButton';
import { BuilderColorModeMenu } from './color-mode';
import { PublishDialog } from './PublishDialog';
import { useIssues } from './issues';
import { TABS } from './NavRail';
import { openLaunchWindow } from './launch';
import { goToSection, goToStart } from '~/router';

function IconTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar() {
  const document = useDocument();
  const fileName = useBuilder((state) => state.fileName);
  const canUndo = useBuilder((state) => (state.history?.past.length ?? 0) > 0);
  const canRedo = useBuilder((state) => (state.history?.future.length ?? 0) > 0);
  const { undo, redo, setDevice, toggleLandscape } = useBuilder.getState();
  const device = useBuilder((state) => state.device);
  const issues = useIssues();
  const libraryApp = useBuilder((state) => state.libraryApp);
  const [publishing, setPublishing] = useState(false);

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-7 items-center justify-center rounded-md bg-primary text-[13px] font-bold text-primary-foreground">
          G
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">
            {document.app.title || 'Untitled app'}
          </p>
          <p className="text-[11px] leading-tight text-muted-foreground">GisBuilder</p>
        </div>
      </div>

      <div className="ml-2 flex items-center gap-0.5">
        <IconTip label="Undo (Ctrl+Z)">
          <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <Undo2Icon />
          </Button>
        </IconTip>
        <IconTip label="Redo (Ctrl+Shift+Z)">
          <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onClick={redo}>
            <Redo2Icon />
          </Button>
        </IconTip>
      </div>

      <div className="mx-auto flex items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={device}
          onValueChange={(value) => value && setDevice(value as Device)}
          aria-label="Preview device"
        >
          <ToggleGroupItem value="desktop" aria-label="Desktop">
            <MonitorIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="tablet" aria-label="Tablet">
            <TabletIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="phone" aria-label="Phone">
            <SmartphoneIcon />
          </ToggleGroupItem>
        </ToggleGroup>
        {device !== 'desktop' && (
          <IconTip label="Rotate">
            <Button variant="ghost" size="icon-sm" aria-label="Rotate device" onClick={toggleLandscape}>
              <RotateCwIcon />
            </Button>
          </IconTip>
        )}
      </div>

      <div className="flex items-center gap-2">
        {issues.length > 0 && (
          <IconTip
            label={issues
              .slice(0, 5)
              .map((issue) => `${describePath(issue.path)}: ${issue.message}`)
              .join('\n')}
          >
            <Button
              variant="ghost"
              size="sm"
              className="text-amber-700 hover:text-amber-800"
              onClick={() => issues[0] && goToSection(issues[0].area)}
            >
              <TriangleAlertIcon />
              {issues.length === 1 ? '1 thing to fix' : `${issues.length} things to fix`}
              {issues[0] && (
                <span className="sr-only">
                  , first in {TABS.find((tab) => tab.id === issues[0]?.area)?.label}
                </span>
              )}
            </Button>
          </IconTip>
        )}
        <MigrationReportButton />
        <IconTip label="Open your app in a new tab">
          <Button variant="outline" size="sm" onClick={() => openLaunchWindow(document)}>
            <ExternalLinkIcon />
            Launch
          </Button>
        </IconTip>
        {libraryApp ? (
          <>
            <SaveState />
            <Button size="sm" onClick={() => setPublishing(true)}>
              <GlobeIcon />
              Publish
            </Button>
            {publishing && <PublishDialog app={libraryApp} onClose={() => setPublishing(false)} />}
          </>
        ) : (
          <IconTip label={`Download ${fileName}`}>
            <Button size="sm" onClick={() => downloadApp(document, fileName)}>
              <DownloadIcon />
              Save
            </Button>
          </IconTip>
        )}
        <BuilderColorModeMenu />
        <IconTip label="Open another app">
          <Button variant="ghost" size="icon-sm" aria-label="Open another app" onClick={goToStart}>
            <FolderOpenIcon />
          </Button>
        </IconTip>
      </div>
    </header>
  );
}

/** Whether the app is saved on the server. */
function SaveState() {
  const state = useBuilder((builder) => builder.saveState);
  const [icon, label] =
    state === 'saving'
      ? [<LoaderCircleIcon key="icon" className="animate-spin" />, 'Saving…']
      : state === 'error'
        ? [<CloudAlertIcon key="icon" />, 'Not saved']
        : [<CloudCheckIcon key="icon" />, 'Saved'];
  return (
    <span
      role="status"
      className={`flex items-center gap-1.5 text-xs [&_svg]:size-4 ${state === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}
      title={
        state === 'error'
          ? 'Changes could not be saved on the server. They are kept in this browser and saved again with your next change.'
          : undefined
      }
    >
      {icon}
      {label}
    </span>
  );
}
