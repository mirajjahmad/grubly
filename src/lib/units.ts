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

// The distance slider moves through these stops: every mile up close, bigger jumps further
// out (suburban folks often drive 30+ miles). The last stop reads "75+ mi".
export const DIST_STOPS_MI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 40, 50, 60, 75];
export const DIST_LAST = DIST_STOPS_MI.length - 1;
export const MAX_DISTANCE_KM = Math.ceil(miToKm(DIST_STOPS_MI[DIST_LAST]));

/** Slider position for a stored km distance (the nearest stop). */
export function distStep(km: number) {
  const mi = kmToMi(km);
  let best = 0;
  DIST_STOPS_MI.forEach((s, i) => {
    if (Math.abs(s - mi) < Math.abs(DIST_STOPS_MI[best] - mi)) best = i;
  });
  return best;
}
/** Stored km distance for a slider position. */
export const stepKm = (i: number) => miToKm(DIST_STOPS_MI[Math.max(0, Math.min(DIST_LAST, Math.round(i)))]);
/** "8 mi", "75+ mi" */
export const fmtStep = (i: number) => `${DIST_STOPS_MI[i]}${i === DIST_LAST ? "+" : ""} mi`;
