import type { BookmarksWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { BookmarkIcon } from 'lucide-react';
import { useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

export default function BookmarksWidget({ config }: WidgetProps<BookmarksWidgetConfig>) {
  const map = useMap();
  const { t } = useWidgetTranslation();
  if (config.bookmarks.length === 0) return <p className="text-sm text-muted-foreground">{t('empty')}</p>;

  return (
    <ul className="space-y-1">
      {config.bookmarks.map((bookmark) => (
        <li key={bookmark.id}>
          <button
            type="button"
            onClick={() => map.fitBounds(bookmark.bounds, { padding: 24 })}
            className="flex w-full items-center gap-3 rounded-md p-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {bookmark.thumbnail ? (
              <img
                src={bookmark.thumbnail}
                alt=""
                className="size-10 shrink-0 rounded object-cover"
                loading="lazy"
              />
            ) : (
              <BookmarkIcon className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate">{bookmark.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
