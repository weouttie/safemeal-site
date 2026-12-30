// Links out of the site. Contributing happens on WeOuttie (sign-in, the form,
// your contributor ID, "My contributions"); this site holds no accounts.
const CONTRIBUTE = 'https://weouttie.com/contribute'

/** A contributor's public profile on WeOuttie. Handles are a-z, 0-9, dot and underscore. */
export function profileUrl(handle: string): string | null {
  return /^[a-z0-9._]{3,20}$/.test(handle) ? `https://weouttie.com/c/${handle}` : null
}

/** The WeOuttie contribute page, opened on the city and diet being looked at. */
export function contributeUrl(opts: { city?: string | null; diet?: string | null } = {}): string {
  const u = new URL(CONTRIBUTE)
  if (opts.city) u.searchParams.set('city', opts.city)
  if (opts.diet) u.searchParams.set('diet', opts.diet)
  u.searchParams.set('from', 'safemeal')
  return u.toString()
}
