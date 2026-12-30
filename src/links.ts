// Links out of the site. Contributing happens on WeOuttie (sign-in, the form,
// your contributor ID, "My contributions"); this site holds no accounts.
const CONTRIBUTE = 'https://weouttie.com/contribute'

/** A contributor's public profile on WeOuttie. Handles are 3-20 of a-z and 0-9, with single hyphens inside. */
export function profileUrl(handle: string): string | null {
  return /^(?=.{3,20}$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle) ? `https://weouttie.com/c/${handle}` : null
}

/** The WeOuttie contribute page, opened on the city and diet being looked at. */
export function contributeUrl(opts: { city?: string | null; diet?: string | null } = {}): string {
  const u = new URL(CONTRIBUTE)
  if (opts.city) u.searchParams.set('city', opts.city)
  if (opts.diet) u.searchParams.set('diet', opts.diet)
  u.searchParams.set('from', 'safemeal')
  return u.toString()
}
