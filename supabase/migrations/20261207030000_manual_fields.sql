-- Which of the top details a person typed in by hand, so reading the RFP again (a replaced file, reading the names again, a new
-- review) never overwrites them. Values: 'questions' (policy and date), 'vendor_selection' and 'location' (city and state).
-- The proposal date and the budget already have their own *_source columns.
alter table public.rfps add column if not exists manual_fields text[] not null default '{}';
