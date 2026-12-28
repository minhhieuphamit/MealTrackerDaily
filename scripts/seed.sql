DELETE FROM meal_overrides WHERE meal_date BETWEEN '2026-12-01' AND '2026-12-31';
INSERT INTO meal_overrides(meal_date,lunch,dinner) VALUES ('2026-12-01',0,0),('2026-12-11',0,0),('2026-12-18',0,0),('2026-12-19',0,0),('2026-12-20',0,0),('2026-12-26',0,0);
