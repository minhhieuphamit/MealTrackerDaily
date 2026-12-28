import { useState } from "react";
import {
  Check,
  Sun,
  Moon,
  CalendarCheck,
  RotateCcw,
  X,
  Clock3,
  Minus,
  NotebookPen,
} from "lucide-react";
import {
  type Meal,
  options,
  count,
  money,
  price,
  weekday,
  week,
  display,
  mode,
} from "../shared";
export type Save = (
  path: string,
  data: unknown,
  method?: string,
) => Promise<boolean>;
const preset = (i: number) => ({ lunch: !!(i & 1), dinner: !!(i & 2) });
export function Calendar({
  days,
  now,
  save,
  busy,
}: {
  days: Meal[];
  now: string;
  save: Save;
  busy: boolean;
}) {
  const [reset, askReset] = useState(false);
  const [bulk, B] = useState(false),
    [selected, S] = useState<string[]>([]),
    [draft, D] = useState<Meal>(),
    [start, A] = useState(days[0].date),
    [end, E] = useState(days.at(-1)!.date);
  const offset = weekday(days[0].date);
  const prev = new Date(days[0].date);
  prev.setUTCDate(0);
  const before = Array.from(
    { length: offset },
    (_, i) => prev.getUTCDate() - offset + 1 + i,
  );
  const toggle = (d: string) =>
    S(
      selected.includes(d) ? selected.filter((x) => x !== d) : [...selected, d],
    );
  async function apply(i: number) {
    if (!selected.length) return;
    if (i === 4 && !confirm("Khôi phục và xóa ghi chú các ngày đã chọn?"))
      return;
    if (
      await save("/meals/bulk-update", {
        dates: selected,
        value: i === 4 ? null : preset(i),
      })
    ) {
      S([]);
      B(false);
    }
  }
  return (
    <section className="calendar">
      <div className="row flex-wrap">
        <h2>Lịch ăn</h2>
        <div className="flex gap-2">
          <button
            disabled={busy}
            onClick={() => {
              B(!bulk);
              S([]);
            }}
          >
            <CalendarCheck />
            {bulk ? "Hủy chọn" : "Chọn nhiều"}
          </button>
          <button
            className="danger"
            aria-label="Đặt lại tháng"
            title="Khôi phục tháng"
            disabled={busy}
            onClick={() => askReset(true)}
          >
            <RotateCcw />
            <span className="hidden sm:inline">Đặt lại tháng</span>
          </button>
        </div>
      </div>
      {bulk && (
        <div className="stack py-4">
          <div className="flex gap-2 flex-wrap items-center">
            <input
              aria-label="Từ ngày"
              type="date"
              min={days[0].date}
              max={days.at(-1)!.date}
              value={start}
              onChange={(e) => A(e.target.value)}
            />
            <input
              aria-label="Đến ngày"
              type="date"
              min={start}
              max={days.at(-1)!.date}
              value={end}
              onChange={(e) => E(e.target.value)}
            />
            <button
              disabled={!start || start > end}
              onClick={() =>
                S(
                  days
                    .filter((d) => d.date >= start && d.date <= end)
                    .map((d) => d.date),
                )
              }
            >
              Chọn khoảng
            </button>
            Đã chọn {selected.length} ngày
          </div>
          <div className="flex flex-wrap gap-2">
            {[...options, "Khôi phục"].map((v, i) => (
              <button
                key={i}
                disabled={!selected.length || busy}
                onClick={() => apply(i)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {week.map((v, i) => (
          <small className="text-center py-3" key={v}>
            <span className="hidden sm:inline">{v}</span>
            <span className="sm:hidden">{i === 6 ? "CN" : "T" + (i + 2)}</span>
          </small>
        ))}
        {before.map((d) => (
          <div key={d} className="cell faded">
            {d}
          </div>
        ))}
        {days.map((d) => (
          <button
            key={d.date}
            disabled={busy}
            aria-pressed={bulk ? selected.includes(d.date) : undefined}
            aria-current={d.date === now ? "date" : undefined}
            aria-label={
              (d.date > now ? "Dự kiến · " : "") +
              display(d.date) +
              " · " +
              options[mode(d)] +
              " · " +
              money(count(d) * price)
            }
            title={
              (d.date > now ? "Dự kiến · " : "") +
              display(d.date) +
              " · " +
              options[mode(d)] +
              " " +
              d.note
            }
            onClick={() => (bulk ? toggle(d.date) : D(d))}
            className={
              "cell c" +
              count(d) +
              (d.date === now ? " today" : "") +
              (selected.includes(d.date) ? " picked" : "")
            }
          >
            <div className="row w-full">
              <b>{+d.date.slice(-2)}</b>
              {d.date === now ? (
                <em>Hôm nay</em>
              ) : d.date > now ? (
                <Clock3 className="forecast" />
              ) : null}
              {selected.includes(d.date) ? (
                <Check />
              ) : (
                <small>
                  {d.note && <NotebookPen />}
                  {count(d)}
                  <span className="hidden md:inline"> bữa</span>
                </small>
              )}
            </div>
            <div className="meals">
              {d.lunch && (
                <span>
                  <Sun className="sun" />
                  <span>Trưa</span>
                </span>
              )}
              {d.dinner && (
                <span>
                  <Moon className="moon" />
                  <span>Tối</span>
                </span>
              )}
              {!count(d) && <Minus />}
            </div>
            <span className="cost">{money(count(d) * price)}</span>
          </button>
        ))}
        {Array.from(
          { length: (7 - ((days.length + offset) % 7)) % 7 },
          (_, i) => (
            <div key={i} className="cell faded">
              {i + 1}
            </div>
          ),
        )}
      </div>
      <div className="legend">
        {["Không ăn", "Một bữa", "Hai bữa"].map((x, i) => (
          <span key={i}>
            <i className={"c" + i} />
            {x}
          </span>
        ))}
        <span>
          <Sun className="sun" />
          Trưa
        </span>
        <span>
          <Moon className="moon" />
          Tối
        </span>
        <span>
          <Clock3 />
          Dự kiến
        </span>
      </div>
      {reset && (
        <dialog
          aria-labelledby="reset-title"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => askReset(false)}
        >
          <div className="stack">
            <h2 id="reset-title">
              Đặt lại tháng {display(start.slice(0, 7))}?
            </h2>
            <p>
              Các bữa ăn sẽ trở về lịch mặc định. Mọi ghi chú trong tháng này sẽ
              bị xóa.
            </p>
            <div className="row">
              <button autoFocus disabled={busy} onClick={() => askReset(false)}>
                Hủy
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save("/meals/reset-month", {
                      month: start.slice(0, 7),
                    })
                  )
                    askReset(false);
                }}
              >
                {busy ? "Đang đặt lại…" : "Xác nhận đặt lại"}
              </button>
            </div>
          </div>
        </dialog>
      )}
      {draft && (
        <dialog
          aria-label="Chỉnh sửa lịch ăn"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => D(undefined)}
        >
          <div className="stack">
            <div className="row">
              <h2>
                {week[weekday(draft.date)]}, {display(draft.date)}
              </h2>
              <button
                aria-label="Đóng"
                title="Đóng"
                onClick={() => D(undefined)}
              >
                <X />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {options.map((v, i) => (
                <button
                  key={i}
                  aria-pressed={mode(draft) === i}
                  className={mode(draft) === i ? "primary" : ""}
                  onClick={() => D({ ...draft, ...preset(i) })}
                >
                  {v}
                </button>
              ))}
            </div>
            {(["lunch", "dinner"] as const).map((k) => (
              <label key={k} className="row meal-option">
                <span>
                  {k === "lunch" ? (
                    <Sun className="sun" />
                  ) : (
                    <Moon className="moon" />
                  )}
                  {k === "lunch" ? "Bữa trưa" : "Bữa tối"}
                </span>
                <input
                  type="checkbox"
                  checked={draft[k]}
                  onChange={() => D({ ...draft, [k]: !draft[k] })}
                />
              </label>
            ))}
            <textarea
              aria-label="Ghi chú"
              placeholder="Ghi chú (không bắt buộc)"
              maxLength={500}
              value={draft.note}
              onChange={(e) => D({ ...draft, note: e.target.value })}
            />
            <div className="row line">
              Tổng tiền<h2>{money(count(draft) * price)}</h2>
            </div>
            <div className="row">
              <button
                disabled={busy}
                onClick={async () => {
                  if (await save("/meals/" + draft.date, null, "DELETE"))
                    D(undefined);
                }}
              >
                Khôi phục mặc định
              </button>
              <button
                disabled={busy}
                className="primary"
                onClick={async () => {
                  const { date, ...rest } = draft;
                  if (await save("/meals/" + date, rest, "PUT")) D(undefined);
                }}
              >
                {busy ? "Đang lưu…" : "Lưu thay đổi"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </section>
  );
}
