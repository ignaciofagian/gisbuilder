import { WidgetRegistry } from '@/core/widgets/registry';
import { aboutWidget } from './about';
import { accountWidget } from './account';
import { addDataWidget } from './add-data';
import { attributeTableWidget } from './attribute-table';
import { basemapGalleryWidget } from './basemap-gallery';
import { bookmarksWidget } from './bookmarks';
import { chartWidget } from './chart';
import { indicatorWidget } from './indicator';
import { coordinatesWidget } from './coordinates';
import { drawWidget } from './draw';
import { editWidget } from './edit';
import { filterWidget } from './filter';
import { extentNavigateWidget } from './extent-navigate';
import { fullscreenWidget } from './fullscreen';
import { homeWidget } from './home';
import { infoSummaryWidget } from './info-summary';
import { layerListWidget } from './layer-list';
import { legendWidget } from './legend';
import { locateWidget } from './locate';
import { measureWidget } from './measure';
import { nearMeWidget } from './near-me';
import { overviewMapWidget } from './overview-map';
import { printWidget } from './print';
import { queryWidget } from './query';
import { scaleBarWidget } from './scale-bar';
import { searchWidget } from './search';
import { selectWidget } from './select';
import { shareWidget } from './share';
import { splashWidget } from './splash';
import { swipeWidget } from './swipe';
import { timeSliderWidget } from './time-slider';
import { zoomWidget } from './zoom';

/**
 * Registry with every built-in widget. To add a custom widget, create a
 * folder next to these with an `index.ts` exporting `defineWidget(...)` and
 * register it here (or on the returned registry in `main.tsx`).
 */
export function createDefaultWidgetRegistry(): WidgetRegistry {
  return new WidgetRegistry()
    .register(aboutWidget)
    .register(accountWidget)
    .register(addDataWidget)
    .register(attributeTableWidget)
    .register(basemapGalleryWidget)
    .register(bookmarksWidget)
    .register(chartWidget)
    .register(indicatorWidget)
    .register(coordinatesWidget)
    .register(drawWidget)
    .register(editWidget)
    .register(filterWidget)
    .register(extentNavigateWidget)
    .register(fullscreenWidget)
    .register(homeWidget)
    .register(infoSummaryWidget)
    .register(layerListWidget)
    .register(legendWidget)
    .register(locateWidget)
    .register(measureWidget)
    .register(nearMeWidget)
    .register(overviewMapWidget)
    .register(printWidget)
    .register(queryWidget)
    .register(scaleBarWidget)
    .register(searchWidget)
    .register(selectWidget)
    .register(shareWidget)
    .register(splashWidget)
    .register(swipeWidget)
    .register(timeSliderWidget)
    .register(zoomWidget);
}
