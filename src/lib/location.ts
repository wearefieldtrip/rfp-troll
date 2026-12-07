// Where the issuer is, for the Location pill. The fit review reports the issuer's city (stored on the RFP) and state (stored as
// Geography tags, docs/specs/tagging.md: "Louisville/KY" or "Out of state", plus the two-letter state code).

const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
  DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico',
}

/** The state's two-letter code among an RFP's tags, or null. */
export function stateCodeFromTags(tags: { tag_group: string; value: string }[]): string | null {
  return tags.find((t) => t.tag_group === 'geography' && /^[A-Z]{2}$/.test(t.value))?.value ?? null
}

/**
 * "Louisville, KY" when both are known. With only a state it is spelled out ("Kentucky"); with only a city, the city.
 * Null with neither: that is "not stated", never "no".
 */
export function placeLabel(city: string | null, stateCode: string | null): string | null {
  const c = city?.trim() || null
  if (c && stateCode) return `${c}, ${stateCode}`
  if (c) return c
  return stateCode ? (STATES[stateCode] ?? stateCode) : null
}

/** Every state for a picker: code and name, in name order. */
export const STATE_OPTIONS = Object.entries(STATES)
  .map(([code, name]) => ({ code, name }))
  .sort((a, b) => a.name.localeCompare(b.name))
