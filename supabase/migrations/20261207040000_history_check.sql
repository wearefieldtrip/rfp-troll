-- "Compare with our history": the AI's short read of how the closest past RFPs (won, lost and passed on) bear on this one.
-- Started by a person. Kept on the RFP so it is there when the page opens; running it again replaces it.
alter table public.rfps
  add column history_check jsonb,
  add column history_checked_at timestamptz,
  add column history_checked_by uuid references public.profiles (id) on delete set null;

create index rfps_history_checked_by_idx on public.rfps (history_checked_by);
