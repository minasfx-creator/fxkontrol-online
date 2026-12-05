-- Cue fields that have no column of their own (firing address, caliber
-- override, chain, aim, fountain parameters…). Without it these were lost
-- when a show was reopened from the cloud, so a re-exported firing script
-- fell back to automatic pin numbers instead of the wired addresses.
alter table public.timeline_items
  add column if not exists extra jsonb;
