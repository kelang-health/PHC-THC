
-- Reduce background cron frequency while preserving functionality.
select cron.alter_job(1, schedule => '*/15 * * * *');
select cron.alter_job(7, schedule => '7 * * * *');

comment on function private.process_report_refresh_queue_v2031() is
'Report refresh queue processor. Scheduled every 15 minutes from 2026-10-06 to reduce background load; manual refresh remains available.';

comment on function private.performance_monitor_scan_v2067() is
'Performance monitor. Scheduled hourly (minute 07) from 2026-10-06 to reduce background monitoring overhead.';
