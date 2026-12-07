// "Compare with our history": the AI reads this RFP and the closest past RFPs (won, lost and passed on, with the reasons and
// notes the team recorded) and says what the history suggests. This file is the part that isn't AI: which past RFPs are
// sent, how each is described, and cleaning what comes back so every point cites a real source.
// See docs/specs/tagging.md, "History check". An identical copy lives in supabase/functions/history-check/.

import { profileFromTags, rankSimilar, whyMatched, type SimilarityProfile } from './similarity.ts'

export type PastRfp = {
  id: string
  client_name: string | null
  title: string
  status: string
  outcome: string | null
  furthest_stage: string | null
  submission_year: number | null
  created_at: string
  closed_reason: string | null
  passed_from_status: string | null
  outcome_notes: string | null
  tags: { tag_group: string; value: string }[]
}

export type Source = { n: number; rfp_id: string; client: string; year: number; percent: number; what: string }
export type HistoryCheck = { headline: string; points: { text: string; sources: number[] }[]; sources: Source[] }

/** Past RFPs below this tag match say little about this one. */
export const MIN_PERCENT = 25
export const MAX_SOURCES = 8
const MAX_POINTS = 3

const OUTCOMES: Record<string, string> = { won: 'Won', lost: 'Lost', no_response: 'No response', qualified: 'Qualified', unknown: 'Unknown' }
const STAGES: Record<string, string> = { submitted: 'Submitted', finalist: 'Finalist', pitched: 'Pitched' }
const PASSED_AT: Record<string, string> = { evaluate: 'Evaluate', questions: 'Questions', proposal: 'Proposal' }

/** How a past RFP turned out, in a few words: "Passed at Questions · Budget, Timeline", "Lost · Finalist". */
export function whatHappened(r: Pick<PastRfp, 'status' | 'outcome' | 'furthest_stage' | 'closed_reason' | 'passed_from_status'>): string {
  if (r.status === 'closed_passed') {
    const step = r.passed_from_status ? PASSED_AT[r.passed_from_status.split('_')[0]] : null
    return ['Passed' + (step ? ` at ${step}` : ''), r.closed_reason ?? ''].filter(Boolean).join(' · ')
  }
  const result = (r.outcome && OUTCOMES[r.outcome]) || (r.status === 'closed_won' ? 'Won' : 'Lost')
  const stage = r.outcome !== 'won' && r.furthest_stage ? STAGES[r.furthest_stage] : null
  return [result, stage].filter(Boolean).join(' · ')
}

const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max)

/** The closest past RFPs (at least MIN_PERCENT alike), best first, each with the lines the AI reads. */
export function pickSources(current: SimilarityProfile, past: PastRfp[], currentId: string, now: Date = new Date()): { sources: Source[]; lines: string[] } {
  const candidates = past
    .filter((r) => r.id !== currentId)
    .map((r) => {
      const year = r.submission_year ?? new Date(r.created_at).getFullYear()
      return { item: r, year, profile: profileFromTags(r.tags, year) }
    })
  const ranked = rankSimilar(current, candidates, candidates.length, now)
    .filter((m) => m.percent >= MIN_PERCENT)
    .slice(0, MAX_SOURCES)

  const sources: Source[] = []
  const lines: string[] = []
  ranked.forEach((m, i) => {
    const n = i + 1
    const client = m.item.client_name ?? m.item.title
    const what = whatHappened(m.item)
    sources.push({ n, rfp_id: m.item.id, client, year: m.year, percent: m.percent, what })
    const note = oneLine(m.item.outcome_notes ?? '', 300)
    lines.push(
      [`[${n}] ${client} (${m.year}), ${m.percent}% similar. Result: ${what}.`, whyMatched(m).join('; ') && `Matched on: ${whyMatched(m).join('; ')}.`, note && `Team note: "${note}"`]
        .filter(Boolean)
        .join(' '),
    )
  })
  return { sources, lines }
}

/** What came back, kept to the shape and limits. A point with no valid source number is dropped: every point must cite. */
export function cleanCheck(raw: unknown, sourceCount: number): { headline: string; points: { text: string; sources: number[] }[] } {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as { headline?: unknown; points?: unknown }
  const headline = typeof obj.headline === 'string' ? oneLine(obj.headline, 240) : ''
  const points = (Array.isArray(obj.points) ? obj.points : []).flatMap((p) => {
    const text = typeof p?.text === 'string' ? oneLine(p.text, 280) : ''
    const cited: unknown[] = Array.isArray(p?.sources) ? p.sources : []
    const sources = [...new Set(cited.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= sourceCount))].sort((a, b) => a - b)
    return text && sources.length > 0 ? [{ text, sources }] : []
  })
  return { headline, points: points.slice(0, MAX_POINTS) }
}
