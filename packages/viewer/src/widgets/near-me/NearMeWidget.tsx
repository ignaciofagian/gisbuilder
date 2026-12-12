import type { LngLat, NearMeWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CrosshairIcon, LoaderCircleIcon, LocateFixedIcon, TriangleAlertIcon } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLayers, useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { showPopup } from '@/core/popup/show-popup';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { boundsOf, fitMapToBounds } from '@/lib/geometry';
import { useHighlightOverlay } from '@/lib/use-highlight-overlay';
import { DistanceInput } from './DistanceInput';
import { circleBounds, circlePolygon, toMeters } from './distance';
import { LocationSearch, type PickedLocation } from './LocationSearch';
import { searchLayer, type LayerResults, type NearbyResult } from './nearby';
import { NearMeResults } from './NearMeResults';
import { useMapPick } from './use-map-pick';

/** Wait after the last distance change before searching, so dragging the slider does not flood the services. */
const SEARCH_DELAY_MS = 300;

/**
 * Lists the features of some layers near a location, like WAB's Near Me
 * widget: the user searches an address, uses their position or clicks the
 * map, picks a distance and gets the features within it by layer, nearest
 * first. A result zooms to the feature, highlights it and opens its popup.
 */
/** The idle hint names only the ways of picking a location this widget offers. */
function pickLocationHint(config: { locate: boolean; mapClick: boolean }): string {
  if (config.locate && config.mapClick) return 'pickLocation';
  if (config.locate) return 'pickLocationOrLocate';
  if (config.mapClick) return 'pickLocationOrClick';
  return 'pickLocationSearch';
}

export default function NearMeWidget({ config, instance }: WidgetProps<NearMeWidgetConfig>) {
  const map = useMap();
  const layers = useLayers();
  const { t, locale } = useWidgetTranslation();
  const [location, setLocation] = useState<PickedLocation | null>(null);
  const [distance, setDistance] = useState(config.proximitySearch ? config.defaultDistance : 0);
  const [groups, setGroups] = useState<LayerResults[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const color = config.highlightColor ? { color: config.highlightColor } : {};
  const areaLayer = useHighlightOverlay({
    id: `near-me-${instance.id}-area`,
    ...color,
    fillOpacity: 0.08,
    width: 2,
  });
  const resultLayer = useHighlightOverlay({
    id: `near-me-${instance.id}-results`,
    ...color,
    fillOpacity: 0.2,
  });
  const focusLayer = useHighlightOverlay({
    id: `near-me-${instance.id}-focus`,
    ...color,
    fillOpacity: 0.45,
    width: 5,
    pointRadius: 11,
  });

  const mapPick = useMapPick(
    instance.id,
    useCallback((lngLat: LngLat) => setLocation({ lngLat, label: formatLngLat(lngLat) }), []),
  );

  // The searched location's marker.
  useEffect(() => {
    if (!location) return;
    const marker = new maplibregl.Marker(config.highlightColor ? { color: config.highlightColor } : {})
      .setLngLat(location.lngLat)
      .addTo(map);
    return () => void marker.remove();
  }, [location, map, config.highlightColor]);

  // Search again whenever the location or the distance changes; a newer search aborts the older one.
  useEffect(() => {
    if (!location) return;
    const radius = toMeters(distance, config.unit);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      areaLayer.show(
        config.showBuffer && radius > 0
          ? [{ type: 'Feature', geometry: circlePolygon(location.lngLat, radius), properties: {} }]
          : [],
      );
      const search = {
        location: location.lngLat,
        radius,
        ...(config.maxResults !== undefined ? { maxResults: config.maxResults } : {}),
        locale,
        untitled: (position: number) => t('untitledFeature', { position }),
        signal: controller.signal,
      };
      const settled = await Promise.allSettled(
        config.layers.map((target) => {
          const layer = layers.find((candidate) => candidate.id === target.layerId);
          if (!layer) return Promise.reject(new Error(t('missingLayer', { layerId: target.layerId })));
          return searchLayer(layer, target, search);
        }),
      );
      if (controller.signal.aborted) return;
      const next: LayerResults[] = settled.map((result, index) => {
        const target = config.layers[index]!;
        const title =
          target.title ?? layers.find((layer) => layer.id === target.layerId)?.title ?? target.layerId;
        const key = `${index}`;
        return result.status === 'fulfilled'
          ? { key, title, ...result.value }
          : { key, title, results: [], total: 0, truncated: false, error: errorMessage(result.reason) };
      });
      setGroups(next);
      setFocusedKey(null);
      resultLayer.show(next.flatMap((group) => group.results.map((entry) => entry.feature)));
      focusLayer.show([]);
      setSearching(false);
      if (config.zoomToResults) {
        const [lng, lat] = location.lngLat;
        fitMapToBounds(map, radius > 0 ? circleBounds(location.lngLat, radius) : [lng, lat, lng, lat], {
          pointZoom: 16,
        });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
      setSearching(false);
    };
  }, [location, distance, config, layers, map, locale, t, areaLayer, resultLayer, focusLayer]);

  const changeLocation = (next: PickedLocation | null): void => {
    setLocation(next);
    if (next) return;
    setGroups(null);
    setFocusedKey(null);
    areaLayer.show([]);
    resultLayer.show([]);
    focusLayer.show([]);
  };

  const locate = (): void => {
    if (!('geolocation' in navigator)) {
      setError(t('locateUnavailable'));
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setLocation({
          lngLat: [position.coords.longitude, position.coords.latitude],
          label: t('myLocation'),
        });
      },
      (failure) => {
        setLocating(false);
        setError(t('locateFailed', { message: failure.message }));
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const focus = (groupKey: string, result: NearbyResult): void => {
    setFocusedKey(`${groupKey}:${result.key}`);
    focusLayer.show([result.feature]);
    const box = boundsOf(result.feature);
    if (box) fitMapToBounds(map, box, { pointZoom: 16, maxZoom: 17 });
    if (config.showPopup) {
      const [lng = 0, lat = 0] = result.position;
      map.once('moveend', () => showPopup(map, { lngLat: [lng, lat], features: [result.identified] }));
    }
  };

  return (
    <div className="space-y-4">
      {config.description && <p className="text-sm text-muted-foreground">{config.description}</p>}
      <div className="space-y-2">
        {config.sources.length > 0 && (
          <LocationSearch
            key={location ? `${location.label}@${location.lngLat.join(',')}` : 'none'}
            sources={config.sources}
            label={location?.label ?? ''}
            onPick={changeLocation}
          />
        )}
        {(config.locate || config.mapClick) && (
          <div className="flex flex-wrap gap-2">
            {config.locate && (
              <Button variant="outline" size="sm" onClick={locate} disabled={locating}>
                {locating ? <LoaderCircleIcon className="animate-spin" /> : <LocateFixedIcon />}
                {t('useMyLocation')}
              </Button>
            )}
            {config.mapClick && (
              <Button
                variant={mapPick.active ? 'default' : 'outline'}
                size="sm"
                aria-pressed={mapPick.active}
                onClick={mapPick.active ? mapPick.stop : mapPick.start}
              >
                <CrosshairIcon />
                {mapPick.active ? t('clickOnMap') : t('pickOnMap')}
              </Button>
            )}
          </div>
        )}
      </div>
      {config.proximitySearch && (
        <DistanceInput
          kind={config.distanceInput}
          unit={config.unit}
          max={config.maxDistance}
          value={distance}
          onChange={setDistance}
        />
      )}
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {!location ? (
        <p className="text-sm text-muted-foreground">{t(pickLocationHint(config))}</p>
      ) : searching || !groups ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
          {t('searching')}
        </p>
      ) : (
        <NearMeResults
          groups={groups}
          unit={config.unit}
          origin={location.lngLat}
          showCounts={config.showCounts}
          showEmptyLayers={config.showEmptyLayers}
          directions={config.directions}
          noResultsMessage={config.noResultsMessage}
          focusedKey={focusedKey}
          onFocus={focus}
        />
      )}
    </div>
  );
}

/** Label of a location picked on the map. */
function formatLngLat([lng, lat]: LngLat): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
