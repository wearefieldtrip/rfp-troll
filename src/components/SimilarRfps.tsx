import { ExternalLinkIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useSimilarList } from '@/lib/base-candidates'
import { OUTCOME_LABELS, STAGE_LABELS } from '@/lib/import-view'
import { isPassed, passLine, passSummary } from '@/lib/pass-history'
import { profileFromTags, whyMatched } from '@/lib/similarity'

const SHOWN = 5

type TagRows = { tag_values: { tag_group: string; value: string } | null }[]
const flat = (rows: TagRows) => rows.flatMap((r) => (r.tag_values ? [r.tag_values] : []))

/** The past RFPs most like this one, by tags, with how each turned out. RFPs the team passed on are here too, with the step and the reasons. */
export function SimilarRfps({ rfpId, year }: { rfpId: string; year: number }) {
  const list = useSimilarList(rfpId, year, { limit: SHOWN })

  if (list.loading) return <Skeleton className="h-32 w-full" />
  if (list.failed) return null

  const current = profileFromTags(flat(list.tagRows), year)
  const hasTags = current.services.length > 0 || current.sector !== null || current.clientType !== null
  const ranked = list.ranked

  return (
    <Card aria-label="Similar past RFPs">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">Similar past RFPs</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!hasTags && ranked.length === 0 ? (
          <p className="text-muted-foreground">
            Nothing to compare yet. Once this RFP is tagged by the fit review, or you add tags with Edit tags in the ⋯ menu, the closest past RFPs show here.
          </p>
        ) : ranked.length === 0 ? (
          <p className="text-muted-foreground">No similar past RFPs yet.</p>
        ) : (
          <>
            {passSummary(ranked) && <p className="text-muted-foreground">{passSummary(ranked)}</p>}
            <ul className="divide-y rounded-md border">
              {ranked.map((m) => {
                const why = whyMatched(m)
                const passed = isPassed(m.item)
                const outcome = passed ? passLine(m.item) : m.item.outcome ? (OUTCOME_LABELS[m.item.outcome] ?? m.item.outcome) : null
                return (
                  <li key={m.item.id} className="space-y-1 px-4 py-3.5">
                    <p className="flex flex-wrap items-baseline gap-x-3">
                      <Link to={`/rfps/${m.item.id}`} className="min-w-0 flex-1 font-medium break-words underline-offset-4 hover:underline">
                        {m.item.client_name ?? m.item.title}
                      </Link>
                      <span className="font-semibold tabular-nums" title="How closely the tags match, highest first.">
                        {m.percent}% similar
                      </span>
                      <span className="text-muted-foreground">
                        {m.year} · {outcome}
                        {!passed && m.item.furthest_stage && m.item.outcome !== 'won' && ` · ${STAGE_LABELS[m.item.furthest_stage] ?? m.item.furthest_stage}`}
                      </span>
                    </p>
                    <p className="text-muted-foreground">{why.join(' · ')}</p>
                    {passed && m.item.outcome_notes && <p className="text-muted-foreground">Note: {m.item.outcome_notes}</p>}
                    {m.item.proposal_doc_id && (
                      <a
                        href={`https://docs.google.com/document/d/${m.item.proposal_doc_id}/edit`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-4"
                      >
                        Proposal Doc
                        <ExternalLinkIcon className="size-3" aria-hidden />
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
