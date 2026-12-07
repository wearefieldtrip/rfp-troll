// The history check runs at the end of the fit review, in the background. A run that has been "running" for longer than this
// was cut off (the function stopped), so it is shown as not running and can be run again.
const STALE_MS = 5 * 60 * 1000

export function historyRunning(rfp: { history_check_status: string | null; history_check_started_at: string | null } | undefined | null, now: Date = new Date()): boolean {
  if (rfp?.history_check_status !== 'running' || !rfp.history_check_started_at) return false
  return now.getTime() - new Date(rfp.history_check_started_at).getTime() < STALE_MS
}
