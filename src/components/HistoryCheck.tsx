import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SparklesIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Database } from '@/lib/database.types'
import { decisionWhen } from '@/lib/decision-text'
import { compareWithHistory } from '@/lib/functions'
import { historyRunning } from '@/lib/history-status'
import type { HistoryCheck as Check } from '@/lib/history-check'

type Rfp = Database['public']['Tables']['rfps']['Row']

const asCheck = (value: unknown): Check | null => {
  const c = value as Partial<Check> | null
  return c && typeof c.headline === 'string' && Array.isArray(c.points) && Array.isArray(c.sources) ? (c as Check) : null
}

/**
 * "Compare with our history": an AI draft of what the closest past RFPs (won, lost and passed on, with the team's own reasons)
 * suggest about this one. It runs by itself as the last part of the fit review, and a person can run it again. Every point
 * cites the past RFPs it rests on. It describes; the team decides.
 */
export function HistoryCheck({ rfp, enabled }: { rfp: Rfp; enabled: boolean }) {
  const queryClient = useQueryClient()
  const check = asCheck(rfp.history_check)
  const run = useMutation({
    mutationFn: () => compareWithHistory(rfp.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['rfps'] }),
  })
  const running = run.isPending || historyRunning(rfp)
  const by = (rfp.history_check as { by?: string | null } | null)?.by

  return (
    <Card aria-label="Compare with our history">
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle className="text-sm font-semibold">Compare with our history</CardTitle>
        <Button variant="outline" size="sm" disabled={!enabled || running} onClick={() => run.mutate()}>
          <SparklesIcon aria-hidden />
          {running ? 'Comparing…' : check || rfp.history_check_status === 'failed' ? 'Compare again' : 'Compare with our history'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {run.error ? (
          <p className="text-destructive">{run.error.message}</p>
        ) : rfp.history_check_status === 'failed' && !running ? (
          <p className="text-destructive">{rfp.history_check_error ?? 'The comparison could not be made.'}</p>
        ) : null}
        {running ? (
          <div className="space-y-2" aria-live="polite">
            <p className="text-muted-foreground">Comparing with past RFPs, including the ones you passed on…</p>
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : !check ? (
          <p className="text-muted-foreground">
            {rfp.history_check_status === 'none'
              ? 'No past RFPs are close enough to compare yet. Once more are tagged and closed, this will have something to say.'
              : enabled
                ? 'The AI reads the closest past RFPs, including the ones you passed on and why, and says what they suggest about this one. It runs at the end of the fit review; it is a draft for you to weigh and never decides.'
                : 'This runs at the end of the fit review, using its tags and findings.'}
          </p>
        ) : (
          <>
            <p className="font-medium">{check.headline}</p>
            {check.points.length > 0 && (
              <ul className="list-disc space-y-1.5 pl-5">
                {check.points.map((p, i) => (
                  <li key={i}>
                    {p.text} <span className="whitespace-nowrap text-muted-foreground">{p.sources.map((n) => `[${n}]`).join(' ')}</span>
                  </li>
                ))}
              </ul>
            )}
            <ol className="space-y-0.5 text-muted-foreground">
              {check.sources.map((s) => (
                <li key={s.n}>
                  [{s.n}]{' '}
                  <Link to={`/rfps/${s.rfp_id}`} className="underline underline-offset-4">
                    {s.client}
                  </Link>{' '}
                  · {s.year} · {s.what} · {s.percent}% similar
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              AI draft{rfp.history_checked_at && ` · ${decisionWhen(rfp.history_checked_at)}`}
              {by && ` · ${by}`} · Only the past RFPs listed here were read.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
