// What the team remembers about RFPs it passed on, put in words for the similar-RFP list and the Pass modal.
// A pass is stored as status Closed · Passed, the reasons joined by ", " (in the order of PASS_REASONS), the step it was
// passed from, and the note. See docs/specs/tagging.md, "Passed RFPs in the similar list".

import { PASS_REASONS } from './decisions.ts'
import { stepOf } from './rfp-status.ts'

export type PassFacts = { status: string; closed_reason: string | null; passed_from_status: string | null; outcome_notes: string | null }

const STEP_NAMES: Record<string, string> = { evaluate: 'Evaluate', questions: 'Questions', proposal: 'Proposal' }

export const isPassed = (r: Pick<PassFacts, 'status'>) => r.status === 'closed_passed'

/** The reasons of one pass, as the list the person checked. */
export function passReasons(closedReason: string | null): string[] {
  return (closedReason ?? '')
    .split(',')
    .map((r) => r.trim())
    .filter((r) => (PASS_REASONS as readonly string[]).includes(r))
}

/** "Passed at Questions · Budget, Timeline". The step is left out when it wasn't recorded. */
export function passLine(r: PassFacts): string {
  const step = r.passed_from_status ? STEP_NAMES[stepOf(r.passed_from_status)] : null
  const reasons = passReasons(r.closed_reason)
  return ['Passed' + (step ? ` at ${step}` : ''), reasons.join(', ')].filter(Boolean).join(' · ')
}

/** How many passes gave each reason, most common first. */
export function reasonCounts(passes: Pick<PassFacts, 'closed_reason'>[]): { reason: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const p of passes) for (const reason of passReasons(p.closed_reason)) counts.set(reason, (counts.get(reason) ?? 0) + 1)
  return [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || PASS_REASONS.indexOf(a.reason as never) - PASS_REASONS.indexOf(b.reason as never))
}

/** "You passed on 2 of the 5 closest matches: Budget ×2, Timeline ×1." Null when none of them was a pass. */
export function passSummary(matches: { item: PassFacts }[]): string | null {
  const passes = matches.map((m) => m.item).filter(isPassed)
  if (passes.length === 0) return null
  const reasons = reasonCounts(passes)
  return `You passed on ${passes.length} of the ${matches.length} closest matches${reasons.length > 0 ? `: ${reasons.map((r) => `${r.reason} ×${r.count}`).join(', ')}` : ''}.`
}
