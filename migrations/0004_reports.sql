INSERT OR IGNORE INTO app_settings(key,value) VALUES
 ('monthly_report_enabled','1'),('monthly_report_send_image','1'),
 ('monthly_report_send_excel','1'),('monthly_report_time','08:00');

ALTER TABLE notification_logs RENAME TO notification_logs_v2;
CREATE TABLE notification_logs (
 id INTEGER PRIMARY KEY, report_month TEXT NOT NULL CHECK(strftime('%Y-%m',report_month||'-01') IS report_month),
 notification_type TEXT NOT NULL CHECK(notification_type IN ('automatic','manual','test','telegram_command')),
 report_format TEXT NOT NULL CHECK(report_format IN ('png','xlsx','text')),
 status TEXT NOT NULL CHECK(status IN ('pending','sent','failed','unknown')),
 attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 3),
 telegram_message_id TEXT, error_message TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, sent_at TEXT
);
INSERT INTO notification_logs SELECT id,report_month,notification_type,'text',status,attempt_count,telegram_message_id,error_message,created_at,updated_at,sent_at FROM notification_logs_v2;
CREATE UNIQUE INDEX automatic_format_once ON notification_logs(report_month,notification_type,report_format) WHERE notification_type='automatic';
CREATE INDEX latest_v3 ON notification_logs(sent_at);
CREATE TABLE telegram_updates(update_id INTEGER PRIMARY KEY,received INTEGER NOT NULL);
CREATE INDEX update_time ON telegram_updates(received);
