/** `rgb(12, 34, 56)` or `rgba(…)` from getComputedStyle, as the `#rrggbb` a colour input needs. */
export function rgbToHex(value: string): string {
  const channels = value
    .match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  if (!channels || channels.length < 3) return '#000000';
  return `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

export function isTransparent(value: string): boolean {
  return value === 'transparent' || /rgba\(.*,\s*0\)$/.test(value);
}

export const px = (value: string | undefined): number => Math.round(Number.parseFloat(value ?? '0') || 0);
