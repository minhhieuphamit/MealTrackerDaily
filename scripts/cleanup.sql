-- Chạy riêng sau khi sao lưu và xác nhận. Không thuộc migrations.
DELETE FROM meal_overrides
WHERE meal_date < '2026-12-01'
  AND (SELECT value FROM app_settings WHERE key='tracking_start_date')='2026-12-01';
