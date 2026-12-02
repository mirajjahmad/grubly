// Distances are stored in km internally (the scoring engine and Google use metres/km);
// everything people see is in miles.
export const KM_PER_MI = 1.609344;
export const miToKm = (mi: number) => mi * KM_PER_MI;
export const kmToMi = (km: number) => km / KM_PER_MI;

/** "0.4 mi", "2.3 mi", "12 mi" */
export function fmtMi(km: number) {
  const mi = kmToMi(km);
  return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}

/** Slider value (whole miles) for a stored km distance. */
export const sliderMi = (km: number) => Math.max(1, Math.round(kmToMi(km)));
export const MAX_MI = 15;
