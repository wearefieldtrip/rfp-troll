-- The history check now runs by itself at the end of the fit review, so it needs a visible status like the other background jobs.
-- running, done, none (nothing close enough to compare with) or failed, with the reason.
alter table public.rfps
  add column history_check_status text check (history_check_status in ('running', 'done', 'none', 'failed')),
  add column history_check_error text,
  add column history_check_started_at timestamptz;
