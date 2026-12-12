/** Saves text as a file through a temporary object URL. */
export function downloadText(text: string, fileName: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Saves a GeoJSON object as a `.geojson` file. */
export function downloadGeoJson(data: object, fileName: string): void {
  downloadText(JSON.stringify(data, null, 2), fileName, 'application/geo+json');
}
