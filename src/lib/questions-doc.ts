// Reads the questions template (a Google Doc) and plans the edits that turn it into one RFP's questions doc.
// Pure functions over the Docs API's JSON, so they are tested here. An identical copy lives in supabase/functions/questions-doc/.

type TextRun = { textRun?: { content?: string } }

export type DocElement = {
  startIndex?: number
  endIndex?: number
  paragraph?: {
    elements?: TextRun[]
    paragraphStyle?: { namedStyleType?: string }
    bullet?: { nestingLevel?: number }
  }
  table?: unknown
}

/** One library question with everything that belongs to it: its answer options, a table, trailing blank lines. */
export type BankGroup = {
  /** The question's number in the library, counting from 0. */
  index: number
  start: number
  end: number
  /** The question and its options, as plain text for the model that picks which ones fit. */
  text: string
}

export type TemplateLayout = {
  groups: BankGroup[]
  /** Where the "Guidelines:" section begins. It is for the team, never for the client, so it is cut. */
  guidelinesStart: number | null
  /** The end of the document body. The last character can't be deleted. */
  docEnd: number
}

const paragraphText = (el: DocElement) =>
  (el.paragraph?.elements ?? []).map((e) => e.textRun?.content ?? '').join('').replace(/\n$/, '')

export function parseTemplate(content: DocElement[]): TemplateLayout {
  const groups: BankGroup[] = []
  let guidelinesStart: number | null = null
  let current: BankGroup | null = null
  const docEnd = content.reduce((max, el) => Math.max(max, el.endIndex ?? 0), 0)

  for (const el of content) {
    if (el.startIndex === undefined || el.endIndex === undefined) continue

    if (el.table) {
      if (current) {
        current.end = el.endIndex
        current.text += '\n   [a table to fill in]'
      }
      continue
    }
    if (!el.paragraph) continue

    const text = paragraphText(el)
    const level = el.paragraph.bullet ? (el.paragraph.bullet.nestingLevel ?? 0) : null

    if (level === null && /^guidelines\b/i.test(text.trim())) {
      guidelinesStart = el.startIndex
      break
    }
    if (level === 0 && text.trim()) {
      current = { index: groups.length, start: el.startIndex, end: el.endIndex, text: text.trim() }
      groups.push(current)
    } else if (current) {
      current.end = el.endIndex
      if (level !== null && text.trim()) current.text += `\n   - ${text.trim()}`
    }
  }
  return { groups, guidelinesStart, docEnd }
}

/** The library as a numbered list for the model. */
export const bankForPrompt = (groups: BankGroup[]) => groups.map((g) => `${g.index + 1}. ${g.text}`).join('\n')

/** Keeps only valid, distinct positions from the model's answer. */
export function cleanKeep(keep: unknown, count: number): Set<number> {
  const kept = new Set<number>()
  if (!Array.isArray(keep)) return kept
  for (const n of keep) if (Number.isInteger(n) && n >= 1 && n <= count) kept.add(n - 1)
  return kept
}

/**
 * Edits that cut the guidelines and every library question that was not kept.
 * Highest position first, so each delete leaves the positions of the ones still to come untouched.
 */
export function cutRequests(layout: TemplateLayout, keep: Set<number>) {
  const requests: object[] = []
  if (layout.guidelinesStart !== null && layout.guidelinesStart < layout.docEnd - 1) {
    requests.push({ deleteContentRange: { range: { startIndex: layout.guidelinesStart, endIndex: layout.docEnd - 1 } } })
  }
  for (const group of [...layout.groups].reverse()) {
    if (keep.has(group.index)) continue
    // A group that runs into the guidelines can't reach past where they start.
    const end = layout.guidelinesStart === null ? group.end : Math.min(group.end, layout.guidelinesStart)
    if (end > group.start) requests.push({ deleteContentRange: { range: { startIndex: group.start, endIndex: end } } })
  }
  return requests
}

/** The header lines the app can fill in. The contact line is filled only when the RFP names one; otherwise it is left for the team. */
export function fillRequests(fields: { title: string; clientName: string | null; date: string; contact?: string | null }) {
  const requests: object[] = [
    { replaceAllText: { containsText: { text: 'RFP:\t#', matchCase: true }, replaceText: `RFP:\t${fields.title}` } },
    { replaceAllText: { containsText: { text: 'DATE:\tDATE', matchCase: true }, replaceText: `DATE:\t${fields.date}` } },
  ]
  if (fields.clientName) {
    requests.push({ replaceAllText: { containsText: { text: 'CLIENT', matchCase: true }, replaceText: fields.clientName } })
  }
  // Last, so nothing in the contact's text is mistaken for the CLIENT placeholder.
  if (fields.contact) {
    requests.push({ replaceAllText: { containsText: { text: 'NAME, TITLE', matchCase: true }, replaceText: fields.contact } })
  }
  return requests
}

/** Where each library question that is left begins. */
export function questionStarts(content: DocElement[]): number[] {
  const starts: number[] = []
  for (const el of content) {
    // The guidelines, if still there, are not questions.
    if (el.paragraph && !el.paragraph.bullet && /^guidelines\b/i.test(paragraphText(el).trim())) break
    if (el.paragraph?.bullet && (el.paragraph.bullet.nestingLevel ?? 0) === 0 && paragraphText(el).trim() && el.startIndex !== undefined) {
      starts.push(el.startIndex)
    }
  }
  return starts
}

const oneLine = (q: string) => q.replace(/\s+/g, ' ').trim()

/**
 * The suggested questions as insertions, each above a different library question so none touch. Google merges
 * suggestions that sit next to each other into one, and then they can only be accepted or rejected together.
 * Question 1 goes above library question 1, question 2 above library question 2, and so on; any left over go at `endAt`.
 * Highest position first, so the positions of the ones still to come stay valid.
 */
export function suggestRequests(starts: number[], endAt: number, questions: string[]) {
  const byPosition = new Map<number, string[]>()
  questions.map(oneLine).filter(Boolean).forEach((question, i) => {
    const at = i < starts.length ? starts[i] : endAt
    byPosition.set(at, [...(byPosition.get(at) ?? []), question])
  })
  return [...byPosition.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([at, group]) => ({ insertText: { location: { index: at }, text: group.map((q) => `${q}\n`).join('') } }))
}

/** How many questions the team is about to send. */
export function countQuestions(content: DocElement[]): number {
  let count = 0
  for (const el of content) {
    const level = el.paragraph?.bullet ? (el.paragraph.bullet.nestingLevel ?? 0) : null
    // The guidelines, if still there, are not questions.
    if (el.paragraph && level === null && /^guidelines\b/i.test(paragraphText(el).trim())) break
    if (level === 0 && paragraphText(el).trim()) count++
  }
  return count
}


const MAX_PART = 120
const part = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

/**
 * Who the RFP says questions go to, from what the model read: "Name, Title, email" (whatever of those it found) and how to
 * send them. Anything not stated stays null, never a guess. An address that isn't shaped like an email is dropped.
 */
export function cleanContact(raw: unknown): { line: string | null; how: string | null } {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const email = part(r.contact_email)
  const parts = [part(r.contact_name), part(r.contact_title), /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '']
    .filter((p) => p && p.length <= MAX_PART)
  const how = part(r.how_to_send)
  return { line: parts.length > 0 ? parts.join(', ') : null, how: how && how.length <= 200 ? how : null }
}
