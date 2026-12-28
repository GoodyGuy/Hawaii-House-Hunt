export function metres(a, b) {
  const x = (b[1] - a[1]) * Math.PI / 180 * Math.cos((a[0] + b[0]) * Math.PI / 360), y = (b[0] - a[0]) * Math.PI / 180;
  return 6371000 * Math.hypot(x, y);
}
export const onOahu = (lat, lon) => lat > 21.2 && lat < 21.75 && lon > -158.35 && lon < -157.6;
