-- The fit review no longer posts the new-RFP notice to Slack by itself. A person sends it, and when and who is kept here.
alter table public.rfps add column if not exists slack_posted_at timestamptz, add column if not exists slack_posted_by uuid references public.profiles(id) on delete set null;
