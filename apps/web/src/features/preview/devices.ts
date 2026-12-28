export const DEVICES = {
  desktop: { label: 'Desktop', width: '100%' },
  tablet: { label: 'Tablet', width: '820px' },
  mobile: { label: 'Mobile', width: '390px' },
} as const;

export type Device = keyof typeof DEVICES;
