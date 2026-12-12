import type { ShareChannel, ShareWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, CopyIcon, MailIcon, Share2Icon } from 'lucide-react';
import { useCallback, useEffect, useId, useState } from 'react';
import { MapControlButton } from '@/components/map-control';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMap, useMapController } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { urlWithView } from '@/core/map/url-view';
import type { WidgetProps } from '@/core/widgets/types';
import { channelUrl } from './share-links';

const CHANNEL_LABELS: Record<Exclude<ShareChannel, 'copy' | 'email'>, string> = {
  x: 'X',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
};

function useShareLink(includeView: boolean): () => string {
  const map = useMap();
  return useCallback(() => {
    const { lng, lat } = map.getCenter();
    return includeView
      ? urlWithView(location.href, { center: [lng, lat], zoom: map.getZoom() })
      : location.href;
  }, [map, includeView]);
}

function SharePanel({ config, link }: { config: ShareWidgetConfig; link: string }) {
  const { t } = useWidgetTranslation();
  const controller = useMapController();
  const title = controller.config.app.title;
  const [copied, setCopied] = useState(false);
  const inputId = useId();

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // No clipboard access (an http page, or permission denied): select the link to copy by hand.
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      input?.focus();
      input?.select();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const canShareNatively = typeof navigator.share === 'function';

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={inputId}>{t('link')}</Label>
        <div className="flex gap-2">
          <Input id={inputId} readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
          {config.channels.includes('copy') && (
            <Button
              variant="outline"
              size="icon"
              aria-label={copied ? t('copied') : t('copy')}
              onClick={() => void copy()}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </Button>
          )}
        </div>
        {config.includeView && <p className="text-xs text-muted-foreground">{t('viewIncluded')}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {canShareNatively && (
          <Button
            variant="secondary"
            onClick={() => void navigator.share({ title, url: link }).catch(() => undefined)}
          >
            <Share2Icon />
            {t('shareVia')}
          </Button>
        )}
        {config.channels.map((channel) =>
          channel === 'copy' ? null : (
            <Button key={channel} variant="outline" asChild>
              <a href={channelUrl(channel, link, title)} target="_blank" rel="noopener noreferrer">
                {channel === 'email' ? (
                  <>
                    <MailIcon />
                    {t('email')}
                  </>
                ) : (
                  CHANNEL_LABELS[channel]
                )}
              </a>
            </Button>
          ),
        )}
      </div>
    </div>
  );
}

export default function ShareWidget({ config, instance }: WidgetProps<ShareWidgetConfig>) {
  const { t } = useWidgetTranslation();
  const buildLink = useShareLink(config.includeView);
  const [link, setLink] = useState<string | null>(null);
  const title = instance.title ?? t('title');

  if (instance.placement.type !== 'map-control') {
    return (
      <div className="p-4">
        <PanelLink config={config} buildLink={buildLink} />
      </div>
    );
  }

  return (
    <>
      <MapControlButton label={title} onClick={() => setLink(buildLink())}>
        <Share2Icon />
      </MapControlButton>
      <Dialog open={link !== null} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          {link && <SharePanel config={config} link={link} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** In a panel the link follows the map, so it always shares the current view. */
function PanelLink({ config, buildLink }: { config: ShareWidgetConfig; buildLink: () => string }) {
  const map = useMap();
  const [link, setLink] = useState(buildLink);
  useEffect(() => {
    if (!config.includeView) return;
    const update = (): void => setLink(buildLink());
    map.on('moveend', update);
    return () => {
      map.off('moveend', update);
    };
  }, [map, config.includeView, buildLink]);
  return <SharePanel config={config} link={link} />;
}
