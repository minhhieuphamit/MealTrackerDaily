import {
  type Meal,
  start,
  isTrackedMonth,
  schedule,
  monthDays,
} from "../shared";
export type Env = {
  DB: D1Database;
  APP_PASSWORD_HASH: string;
  SESSION_SECRET: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};
export async function read(db: D1Database, key: string) {
  if (key + "-z" < start) return [];
  const { results } = await db
    .prepare(
      "SELECT meal_date as date,lunch,dinner,note FROM meal_overrides WHERE meal_date BETWEEN ? AND ?",
    )
    .bind(key + "-" < start ? start : key + "-", key + "-z")
    .all<Meal>();
  return results.map((d) => ({
    ...d,
    lunch: !!d.lunch,
    dinner: !!d.dinner,
    note: d.note || "",
  }));
}
export async function monthly(db: D1Database, m: string) {
  if (!isTrackedMonth(m)) return [];
  return monthDays(m, await read(db, m));
}
export function statement(
  db: D1Database,
  date: string,
  value?: Omit<Meal, "date">,
) {
  const def = schedule(date);
  if (!def) throw Error("UNTRACKED");
  if (
    !value ||
    (!value.note && value.lunch === def.lunch && value.dinner === def.dinner)
  )
    return db
      .prepare("DELETE FROM meal_overrides WHERE meal_date=?")
      .bind(date);
  return db
    .prepare(
      "INSERT INTO meal_overrides(meal_date,lunch,dinner,note) VALUES(?,?,?,?) ON CONFLICT(meal_date) DO UPDATE SET lunch=excluded.lunch,dinner=excluded.dinner,note=excluded.note,updated_at=CURRENT_TIMESTAMP",
    )
    .bind(date, +value.lunch, +value.dinner, value.note || null);
}
