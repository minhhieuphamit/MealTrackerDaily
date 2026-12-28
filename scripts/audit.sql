SELECT name, type, sql FROM sqlite_master WHERE type IN ('table','view','trigger');
PRAGMA foreign_key_list(meal_overrides);
PRAGMA foreign_key_list(notification_logs);
PRAGMA foreign_key_list(login_limits);
SELECT COUNT(*) AS overrides,COUNT(CASE WHEN meal_date<'2026-12-01' THEN 1 END) AS earlier,COUNT(CASE WHEN meal_date>='2026-12-01' THEN 1 END) AS tracked,COUNT(CASE WHEN meal_date LIKE '2026-12-%' THEN 1 END) AS december, (39+COALESCE(SUM(CASE WHEN meal_date LIKE '2026-12-%' THEN lunch+dinner-1-(strftime('%w',meal_date) IN ('0','6')) ELSE 0 END),0))*30000 AS total_dec FROM meal_overrides;
SELECT COUNT(*) AS logs,COUNT(CASE WHEN report_month<'2026-12' THEN 1 END) AS earlier FROM notification_logs;SELECT COUNT(*) AS limits_count FROM login_limits;
SELECT COUNT(*) AS migrations FROM d1_migrations;
