-- Scam Check: one table of reported messages, open to the public.
-- Anyone can read and add a report; votes only change through vote(),
-- so nobody can rewrite or delete someone else's report.

create table public.scam_reports (
  id bigint generated always as identity primary key,
  message text not null check (char_length(message) between 5 and 1000),
  channel text not null check (channel in ('text', 'email', 'call', 'social', 'other')),
  scam_votes int not null default 0,
  legit_votes int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.scam_reports enable row level security;

grant select, insert on public.scam_reports to anon, authenticated;

create policy "Anyone can read reports"
  on public.scam_reports for select
  using (true);

create policy "Anyone can add a report, starting at zero votes"
  on public.scam_reports for insert
  with check (scam_votes = 0 and legit_votes = 0);

-- No update or delete policies: the only change allowed is one vote at a time.
create or replace function public.scam_vote(report_id bigint, is_scam boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update scam_reports
     set scam_votes  = scam_votes  + case when is_scam then 1 else 0 end,
         legit_votes = legit_votes + case when is_scam then 0 else 1 end
   where id = report_id;
$$;

revoke all on function public.scam_vote(bigint, boolean) from public;
grant execute on function public.scam_vote(bigint, boolean) to anon, authenticated;

-- Live updates for new reports and votes.
alter publication supabase_realtime add table public.scam_reports;
