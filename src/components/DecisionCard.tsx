import { useState } from 'react'
import { MoveForwardDialog } from '@/components/MoveForwardDialog'
import { PassDialog } from '@/components/PassDialog'
import { SlackDialog } from '@/components/SlackDialog'
import { Button } from '@/components/ui/button'
import type { Database } from '@/lib/database.types'

type Rfp = Database['public']['Tables']['rfps']['Row']

/**
 * The fit card's buttons. Until the RFP has been posted to Slack, the main button is **Post to Slack**: the person who reviews
 * RFPs sends it to the team first. After that it is **Move forward**. Pass is there the whole time. Every button opens a
 * confirmation first; nothing happens until it is confirmed.
 */
type Props = { rfp: Rfp; scoreText: string | null; enabled: boolean; proposalOnly?: boolean; withoutAnswers?: boolean }

export function DecisionButtons({ rfp, scoreText, enabled, proposalOnly = false, withoutAnswers = false }: Props) {
  const [moving, setMoving] = useState(false)
  const [passing, setPassing] = useState(false)
  const [posting, setPosting] = useState(false)
  // Only at the first decision. Later hand-offs (questions to proposal) are not announced.
  const postFirst = rfp.status === 'evaluate_ready' && !rfp.slack_posted_at

  return (
    <div className="space-y-2">
      <div className="flex gap-3">
        {postFirst ? (
          <Button disabled={!enabled} onClick={() => setPosting(true)}>
            Post to Slack
          </Button>
        ) : (
          <Button disabled={!enabled} onClick={() => setMoving(true)}>
            {proposalOnly ? 'Move to Proposal' : 'Move forward'}
          </Button>
        )}
        <Button variant="outline" disabled={!enabled} onClick={() => setPassing(true)}>
          Pass
        </Button>
      </div>
      {!enabled && <p className="text-sm text-muted-foreground">Run a fit review first. Then decide whether to move forward or pass.</p>}
      {enabled && postFirst && <p className="text-sm text-muted-foreground">Post it to Slack so the team can see it, then move forward. Or pass.</p>}
      <SlackDialog rfpId={rfp.id} alreadyPosted={false} open={posting} onOpenChange={setPosting} />
      <MoveForwardDialog rfp={rfp} scoreText={scoreText} open={moving} onOpenChange={setMoving} proposalOnly={proposalOnly} withoutAnswers={withoutAnswers} />
      <PassDialog rfpId={rfp.id} year={new Date(rfp.created_at).getFullYear()} open={passing} onOpenChange={setPassing} />
    </div>
  )
}
