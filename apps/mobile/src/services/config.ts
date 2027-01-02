/** Infer the computer running Metro only in development. Never send credentials to an insecure release origin. */
export function apiOrigin(configured: string | undefined, metro: string | undefined, development: boolean) {
  const explicit = configured?.trim();
  const address = explicit || (development && metro ? 'http://' + metro : undefined);
  if (!address) return null;
  try {
    const url = new URL(address);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    if (!development && url.protocol !== 'https:') return null;
    if (/\/v1\/?$/.test(url.pathname)) return null;
    if (!explicit) url.port = '3000';
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** An unexpected demo server must never offer sample accounts to a release build. */
export function allowDemo(development: boolean, mode: string | undefined) {
  return development && (!mode || mode === 'demo');
}
