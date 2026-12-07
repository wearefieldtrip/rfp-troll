-- The city the issuer is based in, read by the fit review along with the state (which is stored as a Geography tag).
-- Null when the RFP doesn't show one.
alter table public.rfps add column if not exists city text;
