// The date, time and time zone a person types for one of the RFP's key dates, and how they are stored (the same "moment"
// the reader produces, docs/specs/step-1-evaluate.md, "Dates and times"). Pure, so it is tested.
import { calendarDate, toMoment, type Moment } from './rfp-dates.ts'

export type MomentInputs = { date: string; time: string; tz: string }

/** The time zones the team is likely to need. A zone the RFP gave that isn't here is kept and shown as it is. */
export const ZONES: { value: string; label: string }[] = [
  { value: 'America/New_York', label: 'Eastern (ET)' },
  { value: 'America/Chicago', label: 'Central (CT)' },
  { value: 'America/Denver', label: 'Mountain (MT)' },
  { value: 'America/Phoenix', label: 'Arizona (MST)' },
  { value: 'America/Los_Angeles', label: 'Pacific (PT)' },
  { value: 'America/Anchorage', label: 'Alaska (AKT)' },
  { value: 'Pacific/Honolulu', label: 'Hawaii (HT)' },
  { value: 'UTC', label: 'UTC' },
]

export const NO_INPUTS: MomentInputs = { date: '', time: '', tz: '' }

/** What a stored moment looks like in the form: the day as written in the RFP, the clock time there, and its zone. */
export function momentToInputs(m: Pick<Moment, 'at' | 'hasTime' | 'tz'> | null): MomentInputs {
  if (!m) return NO_INPUTS
  const date = calendarDate(m)
  if (!m.hasTime) return { date, time: '', tz: '' }
  const time = new Date(m.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: m.tz ?? 'UTC' })
  return { date, time, tz: m.tz ?? '' }
}

export const sameInputs = (a: MomentInputs, b: MomentInputs) => a.date === b.date && a.time === b.time && a.tz === b.tz

/**
 * The columns to write for a date a person typed. No day clears it. A day alone is a day only; a time with a zone is the
 * real instant; a time without a zone is kept as written and marked "time zone not stated". The RFP's own wording is cleared,
 * because it no longer matches what is shown.
 */
export function inputsToColumns(prefix: 'proposal_due' | 'questions_due' | 'vendor_selection', inputs: MomentInputs) {
  const moment = toMoment({ date: inputs.date, time: inputs.time, timezone: inputs.tz, wording: '' })
  return {
    [`${prefix}_at`]: moment?.at ?? null,
    [`${prefix}_has_time`]: moment?.hasTime ?? false,
    [`${prefix}_tz`]: moment?.tz ?? null,
    [`${prefix}_text`]: null,
  }
}
