CREATE TABLE meal_overrides (
id INTEGER PRIMARY KEY, meal_date TEXT UNIQUE NOT NULL CHECK(length(meal_date)=10 AND date(meal_date,'+0 days') IS meal_date),
lunch INTEGER NOT NULL CHECK(lunch IN (0,1)), dinner INTEGER NOT NULL CHECK(dinner IN (0,1)),
note TEXT CHECK(length(note)<=500),
created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE notification_logs (
id INTEGER PRIMARY KEY, report_month TEXT NOT NULL CHECK(strftime('%Y-%m',report_month||'-01') IS report_month),
notification_type TEXT NOT NULL CHECK(notification_type IN ('manual','automatic')),
status TEXT NOT NULL CHECK(status IN ('pending','sent','failed','unknown')),
attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 3),
telegram_message_id TEXT, error_message TEXT,
created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,sent_at TEXT);
CREATE UNIQUE INDEX automatic_once ON notification_logs(report_month) WHERE notification_type='automatic';
CREATE INDEX latest ON notification_logs(sent_at);
CREATE TABLE login_limits (client TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE INDEX expiration ON login_limits(expires);
