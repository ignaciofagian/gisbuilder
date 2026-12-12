import type { LngLatLike, Map as MapLibreMap } from 'maplibre-gl';
import type { IdentifiedFeature } from '../layers/types';

/**
 * DOM event, on the map container, that asks the popup controller to show
 * features as if they had been clicked.
 */
export const SHOW_POPUP_EVENT = 'gisbuilder:show-popup';

export interface ShowPopupData {
  lngLat: LngLatLike;
  features: IdentifiedFeature[];
}

/**
 * Opens the app's popup for features found by other means than a click
 * (search, query results...). Widgets call it without depending on the
 * popup controller, which listens on the map container.
 */
export function showPopup(map: MapLibreMap, data: ShowPopupData): void {
  map.getContainer().dispatchEvent(new CustomEvent<ShowPopupData>(SHOW_POPUP_EVENT, { detail: data }));
}
