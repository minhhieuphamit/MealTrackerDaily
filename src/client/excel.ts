import { workbook } from "../workbook";
import type { Meal } from "../shared";
export async function excel(days: Meal[]) {
  const { default: write } =
    await import("write-excel-file/universal-single-thread");
  return write(workbook(days)).toBlob();
}
