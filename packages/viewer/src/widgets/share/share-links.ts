import type { ShareChannel } from '@ignaciofagian/gisbuilder-config';

/** Web URL that shares `link` on a channel; `copy` has none (it uses the clipboard). */
export function channelUrl(channel: Exclude<ShareChannel, 'copy'>, link: string, title: string): string {
  const url = encodeURIComponent(link);
  const text = encodeURIComponent(title);
  switch (channel) {
    case 'email':
      return `mailto:?subject=${text}&body=${url}`;
    case 'x':
      return `https://x.com/intent/post?text=${text}&url=${url}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
  }
}
