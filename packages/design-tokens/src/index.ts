/**
 * The EV360 palette, the same values as the "EV360" variables in Figma, page "1 Start here and Design System".
 * The comment is the Figma name when it is different. On the web the class uses the Figma name: bg-primary-soft, text-text-2.
 */
export const colors = {
  /** color/primary */
  brand: '#00b14f',
  /** color/primary-hover */
  brandHover: '#00994a',
  /** The filled button. White text on color/primary is too weak (2.8 to 1), here it is 5.4 to 1 */
  button: '#007a43',
  buttonHover: '#005c3e',
  /** color/primary-text */
  brandDark: '#007a37',
  /** color/primary-soft */
  brandLight: '#e6f7ed',
  /** color/forest, and color/brand-dark */
  forest: '#004b37',
  header: '#006b49',
  /** color/header-2 */
  headerEnd: '#00332a',
  mint: '#e6f5f1',
  /** color/text */
  ink: '#111827',
  /** color/text-2 */
  muted: '#6b7280',
  /** color/text-disabled */
  inkDisabled: '#9ca3af',
  /** color/bubble */
  paper: '#f1f4f3',
  /** color/bg */
  canvas: '#f7f8fa',
  /** color/border */
  line: '#e5e7eb',
  /** color/border-strong */
  lineStrong: '#8a919e',
  disabled: '#eef0f3',
  /** color/surface */
  white: '#ffffff',
  /** The dark label on a vehicle photo */
  tag: '#363a38',
  /** color/ribbon. Petrol in every chart */
  petrol: '#f26a00',
  /** Electricity in every chart */
  chart: '#00a34a',
  link: '#0a66c2',
  success: '#16a34a',
  successSoft: '#dcfce7',
  /** color/success-text */
  successInk: '#166534',
  warning: '#f59e0b',
  warningSoft: '#fef3c7',
  /** color/warning-text */
  warningInk: '#92400e',
  /** color/error */
  danger: '#dc2626',
  /** color/error-soft */
  dangerSoft: '#fee2e2',
  /** color/error-text */
  dangerInk: '#991b1b',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
/** Figma radius/8, 12, 16 and 999: fields, buttons, cards and dialogs, then chips. */
export const radius = { field: 8, button: 12, card: 16, pill: 999 } as const;
export const typography = { body: 15, heading: 24 } as const;

/** brandDark becomes --ev-brand-dark. */
export const cssName = (name: string) => '--ev-' + name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
