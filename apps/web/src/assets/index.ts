import hero from '@ev360/design-tokens/assets/hero.jpg';
import type { VType } from '@ev360/contracts';
import { evPhotos } from './vehicles';

/** Every picture in the web app, in one place. Illustrations show a vehicle type, not one exact model. */
export const art = {
  /** The Grab EV360 logo the owner sent on 2 January 2027. Wide: about 6 to 1. */
  logo: '/logo.png',
  /** For dark mode: "EV360" is white. */
  logoDark: '/logo-dark.png',
  /** The short logo for the browser tab, the phone icon and the narrow menu. */
  mark: '/favicon.png',
  hero,
  handover: '/vehicles/handover-3w.jpg',
  ev: evPhotos,
  old: { '2W': '/vehicles/old-2w.jpg', '3W': '/vehicles/old-3w.jpg', '4W': '/vehicles/old-4w.jpg' } satisfies Record<VType, string>,
} as const;

const drawn = import.meta.glob<string>('./drawn/*.jpg', { eager: true, import: 'default' });
/** The drawn pictures of the Figma "Service tile": ai, car, check, gift, help, moto, plug, save, sell, trade, trial, tuk. */
export const drawnIcon = (name: string) => drawn[`./drawn/${name}.jpg`];
