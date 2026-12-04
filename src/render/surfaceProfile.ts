/** Ratio of pixels/metre vertically to pixels/metre along the transect. */
export function profileExaggeration(spanMetres: number, widthPixels: number, heightPixels: number, elevationRange: number) {
  return widthPixels > 0 && elevationRange > 0 ? spanMetres * heightPixels * .4 / (widthPixels * elevationRange) : 1;
}
