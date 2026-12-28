CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO app_settings(key,value) VALUES
 ('tracking_start_date','2026-12-01'), ('meal_price','30000'), ('timezone','Asia/Ho_Chi_Minh');
