import { colors, cssName } from '@ev360/design-tokens';

/** Puts the shared palette on the page. Call it once, before the first render. */
export function applyTokens() {
  for (const [name, value] of Object.entries(colors)) {
    document.documentElement.style.setProperty(cssName(name), value);
  }
}
