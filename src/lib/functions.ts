import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'

/** Calls an Edge Function and throws an Error carrying the function's own message. */
export async function invokeFunction(name: string, body: Record<string, unknown>) {
  const { error } = await supabase.functions.invoke(name, { body })
  if (error) {
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
    throw new Error(detail?.error ?? 'Something went wrong. Please try again.')
  }
}

/** `refresh` is for a replaced file: read the details again without touching the title or client. */
export const syncRfpFolder = (rfpId: string, options: { refresh?: boolean } = {}) =>
  invokeFunction('sync-rfp-folder', { rfp_id: rfpId, ...options })

/** The questions doc: build it, retry its suggestions, or mark it sent (`sentOn` is a YYYY-MM-DD day). */
export const questionsDoc = (rfpId: string, action: 'build' | 'suggest' | 'send', options: { sentOn?: string } = {}) =>
  invokeFunction('questions-doc', { rfp_id: rfpId, action, sent_on: options.sentOn })

/** Reads one batch of answers: matches them to the questions, re-scores, and picks up changed dates. */
export const readAnswers = (answersId: string) => invokeFunction('read-answers', { answers_id: answersId })

/** Reads what the RFP asks the proposal to contain, including addenda and the issuer's answers. */
export const buildRequirements = (rfpId: string) => invokeFunction('requirements', { rfp_id: rfpId })

/** Builds the proposal Doc as a copy of a past proposal, matched to what the RFP asks for. Waits for the requirements itself. */
export const proposalDoc = (rfpId: string, baseRfpId: string) => invokeFunction('proposal-doc', { rfp_id: rfpId, base_rfp_id: baseRfpId })

export type RubricCheck =
  | { error: 'access'; serviceAccount: string | null; message: string }
  | { problems: string[]; proposed: string; current: { version: number; content: string } | null; changed: boolean }

/** The rubric Doc: `check` reads it and compares it with the published version; `publish` saves it as the next version. */
export async function rubricDoc(action: 'check', expected?: undefined): Promise<RubricCheck>
export async function rubricDoc(action: 'publish', expected: string): Promise<{ published: boolean; version: number | null }>
export async function rubricDoc(action: 'check' | 'publish', expected?: string) {
  const { data, error } = await supabase.functions.invoke('rubric-doc', { body: { action, expected } })
  if (error) {
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null
    throw new Error(detail?.error ?? 'Something went wrong. Please try again.')
  }
  return data
}

/** Posts the new-RFP notice to the team's Slack channel. `again` is needed to post an RFP that was already posted. */
export const postToSlack = (rfpId: string, again = false) => invokeFunction('slack-notify', { rfp_id: rfpId, again })

/** The AI's short read of how the closest past RFPs (won, lost and passed on) bear on this one. A person starts it. */
export const compareWithHistory = (rfpId: string) => invokeFunction('history-check', { rfp_id: rfpId })
