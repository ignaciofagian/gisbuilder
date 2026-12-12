import type { AddDataUrlType } from '@ignaciofagian/gisbuilder-config';
import { PlusIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useWidgetTranslation, type Translate } from '@/core/i18n';
import { isArcGisLayerUrl } from './formats';

export type UrlTypeChoice = AddDataUrlType | 'auto';

export interface UrlSubmission {
  url: string;
  type: UrlTypeChoice;
}

function typeLabel(type: AddDataUrlType, t: Translate): string {
  switch (type) {
    case 'geojson':
      return t('urlForm.types.geojson');
    case 'arcgis-feature':
      return t('urlForm.types.arcgisFeature');
  }
}

export interface UrlFormProps {
  types: readonly AddDataUrlType[];
  busy: boolean;
  /** Resolves to `true` when the data was added, so the form can be cleared. */
  onSubmit: (submission: UrlSubmission) => Promise<boolean>;
}

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function UrlForm({ types, busy, onSubmit }: UrlFormProps) {
  const { t } = useWidgetTranslation();
  const [url, setUrl] = useState('');
  const [type, setType] = useState<UrlTypeChoice>(types.length === 1 ? (types[0] ?? 'auto') : 'auto');
  const urlId = useId();
  const typeId = useId();
  const hintId = useId();
  const trimmed = url.trim();
  const valid = isHttpUrl(trimmed);
  const detected: AddDataUrlType | null = valid
    ? isArcGisLayerUrl(trimmed)
      ? 'arcgis-feature'
      : 'geojson'
    : null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!valid || busy) return;
    if (await onSubmit({ url: trimmed, type })) setUrl('');
  };

  return (
    <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
      <div className="space-y-1.5">
        <Label htmlFor={urlId}>{t('urlForm.url')}</Label>
        <Input
          id={urlId}
          type="url"
          inputMode="url"
          placeholder="https://.../FeatureServer/0"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-describedby={hintId}
          aria-invalid={trimmed !== '' && !valid}
          autoComplete="off"
        />
        <p id={hintId} className="text-xs text-muted-foreground">
          {type === 'auto' && detected
            ? t('urlForm.detected', { type: typeLabel(detected, t) })
            : t('urlForm.hint')}
        </p>
      </div>
      {types.length > 1 && (
        <div className="space-y-1.5">
          <Label htmlFor={typeId}>{t('urlForm.type')}</Label>
          <Select value={type} onValueChange={(value) => setType(value as UrlTypeChoice)}>
            <SelectTrigger id={typeId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{t('urlForm.auto')}</SelectItem>
              {types.map((candidate) => (
                <SelectItem key={candidate} value={candidate}>
                  {typeLabel(candidate, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <Button type="submit" className="w-full" disabled={!valid || busy}>
        <PlusIcon /> {t('urlForm.submit')}
      </Button>
    </form>
  );
}
