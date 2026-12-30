import { describe, expect, it } from 'vitest'
import { contributeUrl, profileUrl } from './links'

describe('links', () => {
  it('profile links only for valid handles', () => {
    expect(profileUrl('sam-eats')).toBe('https://weouttie.com/c/sam-eats')
    expect(profileUrl('sam.eats')).toBeNull()
    expect(profileUrl('-sam')).toBeNull()
    expect(profileUrl('Bad Handle')).toBeNull()
    expect(profileUrl('"><script>')).toBeNull()
  })
  it('contribute link carries city and diet', () => {
    expect(contributeUrl({ city: 'new-york-city-NY', diet: 'VEGAN' })).toBe('https://weouttie.com/contribute?city=new-york-city-NY&diet=VEGAN&from=safemeal')
  })
})
