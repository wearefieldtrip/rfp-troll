// What Edit details saves. It compares the form with what the RFP had and writes only what a person changed, marking each
// changed piece as typed by the team so reading the RFP again never overwrites it. Pure, so it is tested.
import { momentFrom, type MomentRow } from './moment-columns.ts'
import { inputsToColumns, momentToInputs, NO_INPUTS, sameInputs, type MomentInputs } from './moment-edit.ts'
import { formatBudget, parseBudgetInput } from './rfp-budget.ts'

export type EditablePolicy = 'due' | 'not_allowed' | 'not_stated'

export type EditForm = {
  title: string
  client: string
  city: string
  /** Two-letter code, or '' for none. */
  state: string
  proposal: MomentInputs
  questionsPolicy: EditablePolicy
  questions: MomentInputs
  vendor: MomentInputs
  budget: string
}

export type EditableRfp = MomentRow & {
  title: string
  client_name: string | null
  city: string | null
  due_date_source: string | null
  manual_fields: string[]
  questions_policy: string
  budget_min_usd: number | null
  budget_max_usd: number | null
}

const asPolicy = (p: string): EditablePolicy => (p === 'due' || p === 'not_allowed' ? p : 'not_stated')

/** The form as the RFP has it now. `stateCode` is the issuer's state from the Geography tag, or null. */
export function startForm(rfp: EditableRfp, stateCode: string | null): EditForm {
  return {
    title: rfp.title,
    client: rfp.client_name ?? '',
    city: rfp.city ?? '',
    state: stateCode ?? '',
    proposal: momentToInputs(momentFrom(rfp, 'proposal_due')),
    questionsPolicy: asPolicy(rfp.questions_policy),
    questions: rfp.questions_policy === 'due' ? momentToInputs(momentFrom(rfp, 'questions_due')) : NO_INPUTS,
    vendor: momentToInputs(momentFrom(rfp, 'vendor_selection')),
    budget: formatBudget(rfp.budget_min_usd, rfp.budget_max_usd),
  }
}

export type EditPlan =
  | { ok: true; patch: Record<string, unknown>; stateChanged: boolean; budgetChanged: boolean; budget: { min: number | null; max: number | null } }
  | { ok: false; error: string }

export function planEdit(rfp: EditableRfp, stateCode: string | null, form: EditForm): EditPlan {
  const start = startForm(rfp, stateCode)
  const patch: Record<string, unknown> = {}
  const manual = new Set(rfp.manual_fields)

  const title = form.title.trim()
  if (title !== rfp.title) patch.title = title || rfp.title
  const client = form.client.trim() || null
  if (client !== rfp.client_name) patch.client_name = client

  // A date someone typed is confirmed, not inferred.
  if (!sameInputs(form.proposal, start.proposal)) {
    patch.due_date_source = form.proposal.date ? 'manual' : null
    Object.assign(patch, inputsToColumns('proposal_due', form.proposal))
  }

  if (form.questionsPolicy !== start.questionsPolicy || !sameInputs(form.questions, start.questions)) {
    if (form.questionsPolicy === 'due' && !form.questions.date) return { ok: false, error: 'Choose the day questions are due, or set Questions to Not stated.' }
    patch.questions_policy = form.questionsPolicy
    Object.assign(patch, inputsToColumns('questions_due', form.questionsPolicy === 'due' ? form.questions : NO_INPUTS))
    if (form.questionsPolicy === 'not_stated') manual.delete('questions')
    else manual.add('questions')
  }

  if (!sameInputs(form.vendor, start.vendor)) {
    Object.assign(patch, inputsToColumns('vendor_selection', form.vendor))
    if (form.vendor.date) manual.add('vendor_selection')
    else manual.delete('vendor_selection')
  }

  const city = form.city.trim()
  const stateChanged = form.state !== start.state
  if (city !== start.city.trim() || stateChanged) {
    patch.city = city || null
    if (city || form.state) manual.add('location')
    else manual.delete('location')
  }

  let budgetChanged = false
  let budget = { min: rfp.budget_min_usd, max: rfp.budget_max_usd }
  if (form.budget.trim() !== start.budget) {
    const parsed = parseBudgetInput(form.budget)
    if (!parsed.ok) return { ok: false, error: 'Could not read the budget. Try "$95K", "$95K–$125K", "up to $100K" or "at least $50K", or leave it blank.' }
    budgetChanged = true
    budget = { min: parsed.min, max: parsed.max }
    Object.assign(patch, {
      budget_min_usd: parsed.min,
      budget_max_usd: parsed.max,
      budget_qualifier: null,
      budget_wording: null,
      budget_source: parsed.min !== null || parsed.max !== null ? 'manual' : null,
    })
  }

  if ([...manual].sort().join() !== [...rfp.manual_fields].sort().join()) patch.manual_fields = [...manual]
  return { ok: true, patch, stateChanged, budgetChanged, budget }
}
