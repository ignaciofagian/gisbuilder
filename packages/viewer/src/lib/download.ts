/** Saves a blob as a file through a temporary object URL. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Saves text as a file. */
export function downloadText(text: string, fileName: string, mimeType: string): void {
  downloadBlob(new Blob([text], { type: mimeType }), fileName);
}
/** Saves a GeoJSON object as a `.geojson` file. */
export function downloadGeoJson(data: object, fileName: string): void {
  downloadText(JSON.stringify(data, null, 2), fileName, 'application/geo+json');
}
