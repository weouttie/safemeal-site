// Links out of the site. Contributing happens on WeOuttie (sign-in, the form,
// your contributor ID, "My contributions"); this site holds no accounts.
const CONTRIBUTE = 'https://weouttie.com/contribute'

/** The WeOuttie contribute page, opened on the city and diet being looked at. */
export function contributeUrl(opts: { city?: string | null; diet?: string | null } = {}): string {
  const u = new URL(CONTRIBUTE)
  if (opts.city) u.searchParams.set('city', opts.city)
  if (opts.diet) u.searchParams.set('diet', opts.diet)
  u.searchParams.set('from', 'safemeal')
  return u.toString()
}
