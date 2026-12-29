import { spreadsheet } from "../spreadsheet";
import type { Meal } from "../shared";

export function excel(days: Meal[]) {
  return spreadsheet(days, 1);
}
