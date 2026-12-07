-- Who the RFP says questions go to, read when the questions doc is built, and how to send them (email, portal, ...).
-- Both null when the RFP doesn't say.
alter table public.rfps add column if not exists questions_contact text, add column if not exists questions_send_how text;
