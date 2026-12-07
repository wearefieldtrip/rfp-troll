import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { postToSlack } from '@/lib/functions'

type Props = { rfpId: string; alreadyPosted: boolean; open: boolean; onOpenChange: (open: boolean) => void }

/** Sends the new-RFP notice to the team's Slack channel. Nothing goes out until a person confirms here. */
export function SlackDialog({ rfpId, alreadyPosted, open, onOpenChange }: Props) {
  const queryClient = useQueryClient()
  const post = useMutation({
    mutationFn: () => postToSlack(rfpId, alreadyPosted),
    onSuccess: async () => {
      onOpenChange(false)
      await queryClient.invalidateQueries({ queryKey: ['rfps', rfpId] })
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (post.isPending) return
        onOpenChange(next)
        if (!next) post.reset()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{alreadyPosted ? 'Post to Slack again?' : 'Post this RFP to Slack?'}</DialogTitle>
          <DialogDescription>
            {alreadyPosted
              ? 'This RFP was already posted. Posting again sends a second message to the channel, with the details as they are now.'
              : "The whole team will see it, so check the details first. It's sent from the details as they are now."}
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>The title and client, the services asked for, and a one-sentence description</li>
          <li>The key dates: proposal due, questions due and vendor selected</li>
          <li>A link to this RFP in the app. No fit score, risks or questions are shared</li>
        </ul>
        {post.error && <p className="text-sm text-destructive">{post.error.message}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={post.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={post.isPending} onClick={() => post.mutate()}>
            {post.isPending ? 'Posting…' : 'Post to Slack'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
