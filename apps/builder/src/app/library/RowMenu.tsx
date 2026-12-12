import {
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeOffIcon,
  MoreHorizontalIcon,
  RocketIcon,
  Trash2Icon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { exportUrl, publishedUrl, type LibraryApp } from '~/state/library';
import type { AppStatus } from './library-table';

export interface RowActions {
  onPublish: () => void;
  onUnpublish: () => void;
  onCopyLink: () => void;
  onDelete: () => void;
}

/** The "⋯" menu of a row: publishing, the published app's link, download and delete. */
export function RowMenu({
  app,
  status,
  disabled,
  onPublish,
  onUnpublish,
  onCopyLink,
  onDelete,
}: RowActions & {
  app: LibraryApp;
  status: AppStatus;
  disabled: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={`More actions for ${app.title}`}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {status !== 'published' && (
          <DropdownMenuItem onSelect={onPublish}>
            <RocketIcon />
            {status === 'changed' ? 'Publish changes' : 'Publish'}
          </DropdownMenuItem>
        )}
        {app.publishedAt && (
          <>
            <DropdownMenuItem asChild>
              <a href={publishedUrl(app.id)} target="_blank" rel="noreferrer">
                <ExternalLinkIcon />
                View published app
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onCopyLink}>
              <CopyIcon />
              Copy link
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onUnpublish}>
              <EyeOffIcon />
              Unpublish
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem asChild>
          <a href={exportUrl(app.id)} download>
            <DownloadIcon />
            Download as website
          </a>
        </DropdownMenuItem>
        <div role="separator" className="-mx-1 my-1 h-px bg-border" />
        <DropdownMenuItem
          onSelect={onDelete}
          className="text-destructive focus:bg-destructive/10 focus:text-destructive [&_svg]:text-destructive"
        >
          <Trash2Icon />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
