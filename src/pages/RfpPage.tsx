import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircleIcon, MoreHorizontalIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AdvanceCard } from '@/components/AdvanceCard'
import { ChangeOwnerDialog } from '@/components/ChangeOwnerDialog'
import { DecisionButtons } from '@/components/DecisionCard'
import { DeleteRfpDialog } from '@/components/DeleteRfpDialog'
import { EditRfpDialog } from '@/components/EditRfpDialog'
import { TagsPanel } from '@/components/TagsPanel'
import { EditTagsDialog } from '@/components/EditTagsDialog'
import { HistoryPanel } from '@/components/HistoryPanel'
import { ImportedCard } from '@/components/ImportedCard'
import { KeyFacts } from '@/components/KeyFacts'
import { SlackDialog } from '@/components/SlackDialog'
import { ProgressStrip } from '@/components/ProgressStrip'
import { ProposalSection } from '@/components/ProposalSection'
import { QuestionsRecord, QuestionsSection } from '@/components/QuestionsSection'
import { ReopenDialog } from '@/components/ReopenDialog'
import { ReplaceFileDialog } from '@/components/ReplaceFileDialog'
import { ReviewSection } from '@/components/ReviewSection'
import { SimilarRfps } from '@/components/SimilarRfps'
import { StepSection, UpcomingStep } from '@/components/StepSection'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { decisionWhat, decisionWhen, decisionWho } from '@/lib/decision-text'
import { syncRfpFolder } from '@/lib/functions'
import { momentFrom } from '@/lib/moment-columns'
import { jobStates, type ReviewState } from '@/lib/progress'
import { buildHistory } from '@/lib/history'
import { formatDay } from '@/lib/questions-view'
import { rfpAnswersQuery, rfpDecisionsQuery, rfpDocumentsQuery, rfpQuery, rfpReviewsQuery, teamQuery } from '@/lib/queries'
import { isClosed, statusLabel, statusVariant, stepOf } from '@/lib/rfp-status'
import { cleanBandLabel, MAX_TOTAL } from '@/lib/rubric-structure'
import { supabase } from '@/lib/supabase'

type Dialog = 'edit' | 'tags' | 'owner' | 'replace' | 'reopen' | 'delete' | 'slack' | null

const STEP_TITLES = { questions: 'Questions', proposal: 'Proposal', submitted: 'Submitted' } as const
const STEP_NUMBERS = { questions: 2, proposal: 3, submitted: 4 } as const

export default function RfpPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [rerunning, setRerunning] = useState(false)
  // Whether the Evaluate step is folded. Unset means "follow the status": open until the RFP moves on.
  const [evaluateOpen, setEvaluateOpen] = useState<boolean | null>(null)
  // The same for Questions once the RFP has moved past it.
  const [questionsOpen, setQuestionsOpen] = useState(false)
  // The step the RFP is on is open until someone hides it.
  const [hidden, setHidden] = useState<Record<string, boolean>>({})
  const toggleHidden = (key: string) => setHidden((h) => ({ ...h, [key]: !h[key] }))

  const rfp = useQuery(rfpQuery(id))
  const syncing = rfp.data?.drive_status === 'syncing'
  const documents = useQuery({ ...rfpDocumentsQuery(id), refetchInterval: syncing ? 2500 : false })
  const reviews = useQuery(rfpReviewsQuery(id, rfp.data?.created_at))
  const decisions = useQuery(rfpDecisionsQuery(id))
  const answers = useQuery(rfpAnswersQuery(id))
  const team = useQuery(teamQuery)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['rfps', id] })

  // A finished review moves the RFP to Ready for decision in the database. Pick that up so Move forward and Pass appear
  // without a reload.
  const completeReviews = reviews.data?.filter((r) => r.status === 'complete').length ?? 0
  useEffect(() => {
    if (completeReviews > 0) void queryClient.invalidateQueries({ queryKey: ['rfps', id] })
  }, [completeReviews, id, queryClient])

  const retrySync = useMutation({ mutationFn: () => syncRfpFolder(id), onSettled: refresh })
  // Reading the names again is a sync with the extraction step switched back on.
  const retryNames = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('rfps').update({ extract_status: 'pending', extract_error: null }).eq('id', id)
      if (error) throw error
      await syncRfpFolder(id)
    },
    onSettled: refresh,
  })

  if (rfp.isPending) return <Skeleton className="h-48 w-full max-w-3xl" />
  if (rfp.error) return <p className="text-destructive">Could not load this RFP.</p>

  const data = rfp.data
  const status = data.status
  const step = stepOf(status)
  const closed = isClosed(status)
  const reading = data.extract_status === 'pending' && data.drive_status === 'syncing'
  const completedReview = reviews.data?.find((r) => r.status === 'complete')
  const scoreText = completedReview?.total_score != null ? `${completedReview.total_score} / ${MAX_TOTAL} · ${cleanBandLabel(completedReview.decision_band)}` : null

  const latestReview = reviews.data?.[0]
  const reviewState: ReviewState = completedReview ? 'complete' : latestReview?.status === 'running' ? 'running' : latestReview?.status === 'failed' ? 'failed' : 'none'
  const jobs = jobStates(data, reviewState)
  const retryingJob = retrySync.isPending || retryNames.isPending

  const owner = team.data?.find((p) => p.id === data.owner_id)
  const poster = data.slack_posted_by ? team.data?.find((p) => p.id === data.slack_posted_by) : undefined
  const latestDecision = decisions.data?.[0]
  const evaluateIsCurrent = step === 'evaluate'
  const evaluateExpanded = evaluateOpen ?? evaluateIsCurrent
  // A file that is still being swapped in, or a folder still being set up, shouldn't be reviewed in the meantime.
  const canReview = (documents.data?.length ?? 0) > 0 && !syncing

  const decisionControls = (enabled: boolean) =>
    status === 'evaluate_ready' ? <DecisionButtons rfp={data} scoreText={scoreText} enabled={enabled} /> : null

  // A past RFP from the tracker: no steps to work through, just what the tracker held.
  const imported = data.source !== 'app'
  // The notice is built from the fit review, and a closed RFP is no longer news for the team.
  const canPostToSlack = !imported && !closed && !!completedReview
  const history = buildHistory({ rfp: data, reviews: reviews.data ?? [], decisions: decisions.data ?? [], answers: answers.data ?? [], people: team.data ?? [] })

  return (
    <div className="max-w-6xl lg:grid lg:grid-cols-[minmax(0,48rem)_minmax(0,19rem)] lg:items-start lg:gap-x-16">
      <div className="min-w-0 space-y-10">
        <div>
          <Link to="/" className="text-sm text-muted-foreground hover:underline">
            ← All RFPs
          </Link>
          {data.client_name && <p className="mt-6 text-base text-muted-foreground">{data.client_name}</p>}
          <div className={`${data.client_name ? 'mt-1 ' : 'mt-6 '}flex items-center gap-3`}>
            <h1 className="text-3xl font-semibold tracking-tight">{data.title}</h1>
            <Badge variant={statusVariant(status)}>{statusLabel(status)}</Badge>
            <div className="ml-auto flex items-center gap-2">
            {canPostToSlack && !data.slack_posted_at && (
              <Button variant="outline" onClick={() => setDialog('slack')}>
                Post to Slack
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More actions" />}>
                <MoreHorizontalIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {imported ? null : closed ? (
                  <DropdownMenuItem onClick={() => setDialog('reopen')}>Reopen</DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem disabled={!canReview || !completedReview || latestReview?.status === 'running'} onClick={() => setRerunning(true)}>
                      Run review again
                    </DropdownMenuItem>
                    <DropdownMenuItem disabled={syncing} onClick={() => setDialog('replace')}>
                      Replace RFP file
                    </DropdownMenuItem>
                  </>
                )}
                {canPostToSlack && data.slack_posted_at && <DropdownMenuItem onClick={() => setDialog('slack')}>Post to Slack again</DropdownMenuItem>}
                {!imported && <DropdownMenuItem onClick={() => setDialog('edit')}>Edit details</DropdownMenuItem>}
                <DropdownMenuItem onClick={() => setDialog('tags')}>Edit tags</DropdownMenuItem>
                {!imported && <DropdownMenuItem onClick={() => setDialog('owner')}>Change owner</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setDialog('delete')}>
                  Delete RFP
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
          </div>
          {!imported && (
            <p className="mt-2 text-sm text-muted-foreground">
              Owner: {owner ? (owner.full_name ?? owner.email) : 'No one yet'}
              {data.slack_posted_at && ` · Posted to Slack ${decisionWhen(data.slack_posted_at)}${poster ? ` by ${poster.full_name ?? poster.email}` : ''}`}
            </p>
          )}
        </div>

        {imported && <ImportedCard rfp={data} />}

        {!imported && (
          <>
          {status === 'evaluate_reading' && (
            <ProgressStrip jobs={jobs} retrying={retryingJob} onRetry={(key) => (key === 'names' ? retryNames.mutate() : retrySync.mutate())} />
          )}

          <KeyFacts rfp={data} reading={reading} onRetryDrive={() => retrySync.mutate()} retryingDrive={retrySync.isPending} />
          {(retrySync.error || retryNames.error) && <p className="text-sm text-destructive">{(retrySync.error ?? retryNames.error)?.message}</p>}

          {reading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
              Reading the RFP for its title, client and dates…
            </p>
          )}
          {data.extract_status === 'failed' && (
            <p className="text-sm text-muted-foreground">
              Couldn't read the details from the RFP{data.extract_error ? ` (${data.extract_error})` : ''}. Use Edit details in the ⋯ menu to add them.
            </p>
          )}
          {data.upload_note && <p className="text-sm text-amber-700 dark:text-amber-400">{data.upload_note}</p>}

          <StepSection
            number={1}
            title="Evaluate"
            open={evaluateExpanded}
            onToggle={() => setEvaluateOpen(!evaluateExpanded)}
            summary={
              <>
                {scoreText ? `Fit review · ${scoreText}` : 'Fit review'}
                {latestDecision && ` · ${decisionWhat(latestDecision)} by ${decisionWho(latestDecision)} on ${decisionWhen(latestDecision.decided_at)}`}
              </>
            }
          >
            {reading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <ReviewSection rfpId={id} hasDocuments={canReview} confirming={rerunning} onConfirmingChange={setRerunning} renderDecision={decisionControls} />
            )}
            {!reading && <SimilarRfps rfpId={id} year={new Date(data.created_at).getFullYear()} />}
          </StepSection>

          {step !== 'questions' && step !== 'evaluate' && data.questions_doc_id && (
          <StepSection
            number={STEP_NUMBERS.questions}
            title={STEP_TITLES.questions}
            open={questionsOpen}
            onToggle={() => setQuestionsOpen(!questionsOpen)}
            summary={
              <>
                {data.questions_sent_on ? `${data.questions_sent_count ?? 0} questions sent ${formatDay(data.questions_sent_on)}` : 'Questions doc created'}
                {(answers.data?.length ?? 0) > 0 && ' · answers added'}
              </>
            }
          >
            <QuestionsRecord rfp={data} />
          </StepSection>
        )}

        {step === 'questions' && (
            <StepSection
              number={STEP_NUMBERS.questions}
              title={STEP_TITLES.questions}
              open={!hidden.questions}
              onToggle={() => toggleHidden('questions')}
              summary={data.questions_doc_status === 'ready' ? 'Questions doc ready' : 'Questions doc being created'}
            >
              <QuestionsSection rfp={data} scoreText={scoreText} />
            </StepSection>
          )}

          {step === 'proposal' && (
            <StepSection
              number={STEP_NUMBERS.proposal}
              title={STEP_TITLES.proposal}
              open={!hidden.proposal}
              onToggle={() => toggleHidden('proposal')}
              summary={data.proposal_draft_status === 'ready' ? 'Proposal doc ready' : data.proposal_draft_status === 'failed' ? "Proposal doc couldn't be created" : 'Proposal doc being created'}
            >
              <ProposalSection rfp={data} />
              <AdvanceCard rfpId={id} status={status} />
            </StepSection>
          )}

          {step === 'submitted' && (
            <StepSection number={STEP_NUMBERS.submitted} title={STEP_TITLES.submitted} open={!hidden.submitted} onToggle={() => toggleHidden('submitted')}>
              <AdvanceCard rfpId={id} status={status} />
            </StepSection>
          )}

          {/* The steps still ahead, so the whole path is visible. */}
          {step === 'evaluate' && <UpcomingStep number={STEP_NUMBERS.questions} title={STEP_TITLES.questions} note="Starts when you move forward from Evaluate" />}
          {(step === 'evaluate' || step === 'questions') && <UpcomingStep number={STEP_NUMBERS.proposal} title={STEP_TITLES.proposal} note="Starts when you move forward" />}
          {(step === 'evaluate' || step === 'questions' || step === 'proposal') && <UpcomingStep number={STEP_NUMBERS.submitted} title={STEP_TITLES.submitted} note="After the proposal is sent" />}
          </>
        )}

        <ChangeOwnerDialog rfpId={id} ownerId={data.owner_id} open={dialog === 'owner'} onOpenChange={(open) => setDialog(open ? 'owner' : null)} />
        <ReplaceFileDialog rfpId={id} open={dialog === 'replace'} onOpenChange={(open) => setDialog(open ? 'replace' : null)} />
        <SlackDialog rfpId={id} alreadyPosted={!!data.slack_posted_at} open={dialog === 'slack'} onOpenChange={(open) => setDialog(open ? 'slack' : null)} />
        <ReopenDialog rfpId={id} passed={status === 'closed_passed'} open={dialog === 'reopen'} onOpenChange={(open) => setDialog(open ? 'reopen' : null)} />
        <EditRfpDialog
          rfp={{
            id,
            title: data.title,
            client_name: data.client_name,
            proposal: momentFrom(data, 'proposal_due'),
          }}
          open={dialog === 'edit'}
          onOpenChange={(open) => setDialog(open ? 'edit' : null)}
        />
        <EditTagsDialog rfpId={id} imported={imported} open={dialog === 'tags'} onOpenChange={(open) => setDialog(open ? 'tags' : null)} />
        <DeleteRfpDialog
          rfp={{ id, title: data.title, drive_folder_id: data.drive_folder_id }}
          open={dialog === 'delete'}
          onOpenChange={(open) => setDialog(open ? 'delete' : null)}
        />
      </div>

      <aside className="mt-10 space-y-6 lg:mt-0">
        <div className="rounded-xl border p-5">
          <HistoryPanel entries={history} />
        </div>
        <div className="rounded-xl border p-5">
          <TagsPanel rfpId={id} onEdit={() => setDialog('tags')} />
        </div>
      </aside>
    </div>
  )
}
