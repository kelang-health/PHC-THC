set local lock_timeout='3s';
create index if not exists elderly9_observation_v2253_idx on public.elderly9_domain_results (session_id) include (source_pcucode, source_pid) where status='observation';