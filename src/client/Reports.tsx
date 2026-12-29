import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  FileSpreadsheet,
  ImageDown,
  Wallet,
  CalendarCheck,
  Sun,
  Moon,
  Utensils,
  Send,
} from "lucide-react";
import {
  summary,
  money,
  price,
  annual,
  throughDate,
  display,
  type YearRow,
  report,
  type Meal,
} from "../shared";

type Stats = ReturnType<typeof summary>;
export function Cards({ s, past }: { s: Stats; past: boolean }) {
  return (
    <div className="cards">
      <section>
        <span>
          <Wallet />
          {past ? "Tổng tiền tháng" : "Dự kiến cả tháng"}
        </span>
        <strong>{money(s.amount)}</strong>
        <small>Mặc định {money(s.baseline)}</small>
      </section>
      <section>
        <span>
          <CalendarCheck />
          Đến hôm nay
        </span>
        <strong>{money(s.toDate)}</strong>
        <progress
          aria-label="Chi phí đến hôm nay"
          max={s.amount || 1}
          value={s.toDate}
        />
      </section>
      <section>
        <span>
          <Utensils />
          Số bữa theo lịch
        </span>
        <strong>{s.total}</strong>
        <small>
          <Sun className="sun" />
          {s.lunch} trưa <Moon className="moon" />
          {s.dinner} tối
        </small>
      </section>
    </div>
  );
}
export function Ratio({ s }: { s: Stats }) {
  const groups = s.groups.slice(0, 3),
    n = groups.reduce((a, g) => a + g.size, 0);
  return (
    <section>
      <h2>Tỷ lệ ngày ăn</h2>
      <div className="breakdown">
        <div
          className="ring"
          style={{
            background:
              "conic-gradient(var(--green) " +
              (groups[0].size / n) * 100 +
              "%,var(--blue) 0 " +
              (1 - groups[2].size / n) * 100 +
              "%,var(--rose) 0)",
          }}
        >
          <b>{n} ngày</b>
        </div>
        <div className="stack grow">
          {groups.map((g, i) => (
            <div key={i} className="row">
              <span>
                <i className={"c" + (2 - i)} />
                {g.label}
              </span>
              <b>{g.size}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
const labels = {
  past: "Đã qua",
  current: "Hiện tại",
  future: "Dự kiến",
  untracked: "Chưa theo dõi",
};
export function Year({
  rows,
  m,
  full,
  select,
}: {
  rows: YearRow[];
  m: string;
  full: boolean;
  select: (v: string) => void;
}) {
  const a = annual(rows),
    max = Math.max(
      1,
      ...rows.map((r) => (r.status === "untracked" ? 0 : r.amount)),
    );
  return (
    <section className="stack year-report">
      <div className="row flex-wrap">
        <h2>Chi phí theo tháng · {m.slice(0, 4)}</h2>
        <small>Đơn vị nghìn đồng</small>
      </div>
      {full && (
        <>
          <div className="year-values">
            <div>
              Đến hôm nay<strong>{money(a.spent)}</strong>
              {a.spent / price} bữa
            </div>
            <div>
              Dự kiến còn lại<strong>{money(a.remaining)}</strong>
              {a.remaining / price} bữa
            </div>
            <div>
              Tổng theo lịch<strong>{money(a.projected)}</strong>
              {a.projected / price} bữa
            </div>
          </div>
          {a.average === null ? (
            <p>Chưa có tháng đã theo dõi trong năm.</p>
          ) : (
            <div className="stack">
              <b>
                Trung bình {a.months} tháng · {money(a.average)}/tháng
              </b>
              <p>
                Tính đến hôm nay · Cao nhất tháng {a.high} · Thấp nhất tháng{" "}
                {a.low}
              </p>
            </div>
          )}
        </>
      )}
      <div className="bars">
        {rows.map((r, i) => {
          const tracked = r.status !== "untracked",
            value = tracked ? r.amount : 0;
          const title =
            "Tháng " +
            (i + 1) +
            " · " +
            labels[r.status] +
            (tracked ? " · " + money(value) : "");
          return (
            <button
              key={r.month}
              aria-label={title}
              data-tip={title}
              aria-disabled={!tracked}
              aria-current={r.month === m ? "true" : undefined}
              onClick={() => tracked && select(r.month)}
            >
              <small>{tracked ? value / 1000 : "—"}</small>
              <div
                className="bar"
                style={{
                  height: tracked ? Math.max(2, (value / max) * 110) : 3,
                }}
              >
                {tracked && (
                  <div
                    style={{
                      height: value ? (r.toDate / value) * 100 + "%" : "0%",
                    }}
                  />
                )}
              </div>
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="legend">
        <span>
          <i className="c2" />
          Đến hôm nay
        </span>
        <span>
          <i className="stripe" />
          Dự kiến
        </span>
        <span>— Chưa theo dõi</span>
      </div>
      {full && (
        <div className="year-table">
          <div>
            <b>Tháng</b>
            <b>Trạng thái</b>
            <b>Đến nay</b>
            <b>Cả tháng</b>
          </div>
          {rows.map((r, i) => (
            <div key={r.month}>
              <b>{i + 1}</b>
              <span>{labels[r.status]}</span>
              <span>
                {r.status === "untracked" || r.status === "future"
                  ? "—"
                  : money(r.toDate)}
              </span>
              <b>{r.status === "untracked" ? "—" : money(r.amount)}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
// Share an in-flight export with a click, but let the next click retry failures.
function prepare(create: () => Promise<Blob>) {
  let file: Promise<Blob> | undefined;
  return () => (file ??= create().catch((error) => {
    file = undefined;
    throw error;
  }));
}

export function Monthly({
  days: month,
  now,
  notify,
  send,
  busy,
}: {
  days: Meal[];
  notify: (v: string) => void;
  now: string;
  send: (until?: string) => void;
  busy: boolean;
}) {
  const [toDate, setToDate] = useState(false);
  const canSplit = month[0].date <= now && now < month.at(-1)!.date;
  const until = canSplit && toDate ? now : undefined;
  const days = useMemo(() => until ? throughDate(month, until) : month, [month, until]);
  const s = summary(days),
    [dark, set] = useState(false),
    [loading, L] = useState(false);
  const files = useMemo(() => ({
    excel: prepare(async () => (await import("./excel")).excel(days)),
    light: prepare(async () => (await import("./poster")).poster(days, false)),
    dark: prepare(async () => (await import("./poster")).poster(days, true)),
  }), [days]);
  const png = dark ? files.dark : files.light;

  useEffect(() => {
    const warm = () => {
      void Promise.allSettled([files.excel(), png()]);
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(warm, { timeout: 500 });
      return () => cancelIdleCallback(id);
    }
    const timer = setTimeout(warm, 50);
    return () => clearTimeout(timer);
  }, [files, png]);

  async function output(kind: number) {
    L(true);
    try {
      if (!kind) {
        await navigator.clipboard.writeText(report(days));
        notify("Đã sao chép báo cáo");
      } else {
        const blob = await (kind === 1 ? files.excel() : png());
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download =
          "MealTracker_" +
          days[0].date.slice(0, 7) +
          (until ? "_den_" + until : "") +
          (kind === 1 ? ".xlsx" : ".png");
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch {
      notify("Không thể xuất báo cáo. Kiểm tra mạng và quyền trình duyệt.");
    } finally {
      L(false);
    }
  }
  return (
    <section className="stack">
      {canSplit && (
        <div className="segmented w-fit" role="group" aria-label="Phạm vi xuất báo cáo">
          <button aria-pressed={!toDate} onClick={() => setToDate(false)}>Cả tháng</button>
          <button aria-pressed={toDate} onClick={() => setToDate(true)}>Đến hôm nay</button>
        </div>
      )}
      <strong>{display(days[0].date)} – {display(days.at(-1)!.date)} · {money(s.amount)}</strong>
      <h2>
        Chi tiết {days.length} ngày · {money(price)}/bữa
      </h2>
      {s.groups.map((g, i) => (
        <div key={i} className="line">
          <div className="row flex-wrap">
            <b className="group-title">
              {i < 3 ? (
                <i className={"c" + (2 - i)} />
              ) : i === 3 ? (
                <Sun className="sun" />
              ) : (
                <Moon className="moon" />
              )}
              {g.label} ({g.size} ngày)
            </b>
            <span>
              {g.meals} bữa · {money(g.meals * price)}
            </span>
          </div>
          <small>{g.dates}</small>
        </div>
      ))}
      <small>Nhóm một bữa gồm các ngày chỉ ăn trưa hoặc chỉ ăn tối.</small>
      <div className="flex flex-wrap gap-2">
        <button disabled={loading} onClick={() => output(0)}>
          <Copy />
          Sao chép
        </button>
        <button disabled={loading} onClick={() => output(1)}>
          <FileSpreadsheet />
          Excel
        </button>
        <button disabled={loading} onClick={() => output(2)}>
          <ImageDown />
          Ảnh PNG
        </button>
        <label>
          <input type="checkbox" checked={dark} onChange={() => set(!dark)} />
          Ảnh nền tối
        </label>
        <button disabled={busy} onClick={() => send(until)}>
          <Send />
          Telegram
        </button>
      </div>
    </section>
  );
}
