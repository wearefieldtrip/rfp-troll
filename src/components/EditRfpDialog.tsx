import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import type { Database } from '@/lib/database.types'
import { STATE_OPTIONS, stateCodeFromTags } from '@/lib/location'
import { ZONES, type MomentInputs } from '@/lib/moment-edit'
import { rfpTagsQuery } from '@/lib/queries'
import { planEdit, startForm, type EditForm as Form } from '@/lib/rfp-edit'
import { budgetBand, geographyValues } from '@/lib/review-tags'
import { supabase } from '@/lib/supabase'

type Rfp = Database['public']['Tables']['rfps']['Row']

type Props = { rfp: Rfp; open: boolean; onOpenChange: (open: boolean) => void }

const selectClass =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30'

/** Edit details: the title and client, and every piece in the row at the top of the page. Only what is changed is saved,
 * and each changed piece is remembered as typed by the team, so reading the RFP again never overwrites it. */
export function EditRfpDialog({ rfp, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit details</DialogTitle>
          <DialogDescription>
            Changing the title or client here does not rename the Drive folder. What you change is kept as entered by your team, and reading the RFP again won't overwrite it.
          </DialogDescription>
        </DialogHeader>
        {open && <EditBody rfp={rfp} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function DateFields({ idPrefix, value, onChange, disabled = false }: { idPrefix: string; value: MomentInputs; onChange: (next: MomentInputs) => void; disabled?: boolean }) {
  // A zone the RFP gave that isn't in the list is kept.
  const known = ZONES.some((z) => z.value === value.tz)
  return (
    <div className="grid grid-cols-[1fr_6.5rem] gap-2 sm:grid-cols-[1fr_6.5rem_1fr]">
      <Input id={`${idPrefix}-date`} type="date" aria-label="Day" value={value.date} disabled={disabled} onChange={(e) => onChange({ ...value, date: e.target.value })} />
      <Input id={`${idPrefix}-time`} type="time" aria-label="Time (optional)" value={value.time} disabled={disabled} onChange={(e) => onChange({ ...value, time: e.target.value })} />
      <select
        aria-label="Time zone"
        className={`${selectClass} col-span-2 sm:col-span-1`}
        value={value.tz}
        disabled={disabled || !value.time}
        onChange={(e) => onChange({ ...value, tz: e.target.value })}
      >
        <option value="">{value.time ? 'Time zone not stated' : 'Time zone'}</option>
        {!known && value.tz && <option value={value.tz}>{value.tz}</option>}
        {ZONES.map((z) => (
          <option key={z.value} value={z.value}>
            {z.label}
          </option>
        ))}
      </select>
    </div>
  )
}

const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="space-y-2">
    <Label>
      {label} {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
    </Label>
    {children}
  </div>
)

function EditBody({ rfp, onDone }: { rfp: Rfp; onDone: () => void }) {
  const queryClient = useQueryClient()
  const tags = useQuery(rfpTagsQuery(rfp.id))
  if (tags.isPending) return <Skeleton className="h-64 w-full" />
  const stateCode = stateCodeFromTags((tags.data ?? []).flatMap((t) => (t.tag_values ? [t.tag_values] : [])))
  return <EditFields rfp={rfp} stateCode={stateCode} existingTags={tags.data ?? []} onDone={onDone} queryClient={queryClient} />
}

type TagRows = { id: string; tag_value_id: string; confirmed: boolean; tag_values: { tag_group: string; value: string } | null }[]

function EditFields({ rfp, stateCode, existingTags, onDone, queryClient }: { rfp: Rfp; stateCode: string | null; existingTags: TagRows; onDone: () => void; queryClient: ReturnType<typeof useQueryClient> }) {
  const [form, setForm] = useState<Form>(() => startForm(rfp, stateCode))
  const [problem, setProblem] = useState<string | null>(null)
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))

  const save = useMutation({
    mutationFn: async () => {
      const plan = planEdit(rfp, stateCode, form)
      if (!plan.ok) throw new Error(plan.error)
      if (Object.keys(plan.patch).length > 0) {
        const { error } = await supabase.from('rfps').update(plan.patch as Database['public']['Tables']['rfps']['Update']).eq('id', rfp.id)
        if (error) throw new Error('Could not save. Please try again.')
      }
      const { data: auth } = await supabase.auth.getUser()
      const by = auth.user?.id ?? null

      // The state is the Geography tag: Louisville/KY or Out of state, plus the state. A person's choice is confirmed.
      if (plan.stateChanged) {
        const wanted = geographyValues(form.state || null)
        const { data: values, error } = await supabase.from('tag_values').select('id, value').eq('tag_group', 'geography')
        if (error) throw new Error('Saved, but the state tag could not be updated.')
        const ids: string[] = []
        for (const value of wanted) {
          let id = values.find((v) => v.value.toLowerCase() === value.toLowerCase())?.id
          if (!id) {
            const created = await supabase.from('tag_values').insert({ tag_group: 'geography', value }).select('id').single()
            id = created.data?.id
          }
          if (id) ids.push(id)
        }
        const old = existingTags.filter((t) => t.tag_values?.tag_group === 'geography').map((t) => t.id)
        if (old.length > 0) await supabase.from('rfp_tags').delete().in('id', old)
        if (ids.length > 0) await supabase.from('rfp_tags').insert(ids.map((tag_value_id) => ({ rfp_id: rfp.id, tag_value_id, source: 'person', confirmed: true, updated_by: by })))
      }

      // The budget band is worked out from the stated budget. A band a person has confirmed is left alone.
      if (plan.budgetChanged) {
        const bandTags = existingTags.filter((t) => t.tag_values?.tag_group === 'budget_band')
        if (!bandTags.some((t) => t.confirmed)) {
          const { data: values } = await supabase.from('tag_values').select('id, value').eq('tag_group', 'budget_band')
          const id = values?.find((v) => v.value === budgetBand(plan.budget.min, plan.budget.max))?.id
          if (bandTags.length > 0) await supabase.from('rfp_tags').delete().in('id', bandTags.map((t) => t.id))
          if (id) await supabase.from('rfp_tags').insert({ rfp_id: rfp.id, tag_value_id: id, source: 'ai', confirmed: false })
        }
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['rfps'] })
      await queryClient.invalidateQueries({ queryKey: ['tags'] })
      onDone()
    },
    onError: (err) => setProblem(err.message),
  })

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setProblem(null)
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="edit-title">Title</Label>
        <Input id="edit-title" required value={form.title} onChange={(e) => set('title', e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="edit-client">Client</Label>
        <Input id="edit-client" value={form.client} onChange={(e) => set('client', e.target.value)} />
      </div>

      <Field label="Location">
        <div className="grid grid-cols-[1fr_11rem] gap-2">
          <Input aria-label="City" placeholder="City" value={form.city} onChange={(e) => set('city', e.target.value)} />
          <select aria-label="State" className={selectClass} value={form.state} onChange={(e) => set('state', e.target.value)}>
            <option value="">State</option>
            {STATE_OPTIONS.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </Field>

      <Field label="Proposal due" hint="(time and time zone are optional)">
        <DateFields idPrefix="edit-proposal" value={form.proposal} onChange={(v) => set('proposal', v)} />
      </Field>

      <Field label="Questions">
        <select aria-label="Questions" className={selectClass} value={form.questionsPolicy} onChange={(e) => set('questionsPolicy', e.target.value as Form['questionsPolicy'])}>
          <option value="due">Due by a date</option>
          <option value="not_allowed">Not allowed</option>
          <option value="not_stated">Not stated</option>
        </select>
        {form.questionsPolicy === 'due' && <DateFields idPrefix="edit-questions" value={form.questions} onChange={(v) => set('questions', v)} />}
      </Field>

      <Field label="Vendor selected">
        <DateFields idPrefix="edit-vendor" value={form.vendor} onChange={(v) => set('vendor', v)} />
      </Field>

      <div className="space-y-2">
        <Label htmlFor="edit-budget">
          Budget <span className="font-normal text-muted-foreground">(for example $95K–$125K, up to $100K, at least $50K; blank for none)</span>
        </Label>
        <Input id="edit-budget" value={form.budget} onChange={(e) => set('budget', e.target.value)} />
      </div>

      {problem && <p className="text-sm text-destructive">{problem}</p>}
      <DialogFooter>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      </DialogFooter>
    </form>
  )
}
