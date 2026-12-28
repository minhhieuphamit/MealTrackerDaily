import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
} from "lucide-react";
import { firstMonth, pad } from "../shared";
const minimum = Number(firstMonth.slice(0, 4)),
  maximum = 2999;
function shift(m: string, n: number) {
  const date = new Date(m + "-01");
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 7);
}
export function MonthPicker({
  m,
  now,
  busy,
  select,
}: {
  m: string;
  now: string;
  busy: boolean;
  select: (value: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null);
  const [year, Y] = useState(+m.slice(0, 4)),
    [years, grid] = useState(false);
  const start = Math.floor(year / 12) * 12;
  const current = now.slice(0, 7);
  const home = current < firstMonth ? firstMonth : current;
  function choose(v: string) {
    if (v < firstMonth || v > maximum + "-12" || busy) return;
    popup.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    select(v);
  }
  function focusGrid() {
    const root = popup.current!;
    const target =
      root.querySelector<HTMLButtonElement>("[aria-pressed=true]") ??
      root.querySelector<HTMLButtonElement>(".choices button:enabled");
    target?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (popup.current?.matches(":popover-open")) focusGrid();
  }, [year, years]);
  useEffect(() => {
    function place() {
      const el = popup.current;
      if (!el?.matches(":popover-open")) return;
      const r = trigger.current!.getBoundingClientRect();
      el.style.left =
        Math.max(
          8,
          Math.min(
            innerWidth - el.offsetWidth - 8,
            r.left + r.width / 2 - el.offsetWidth / 2,
          ),
        ) + "px";
      el.style.top =
        Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 8)) +
        "px";
    }
    const pop = popup.current!;
    function handle() {
      if (pop.matches(":popover-open")) {
        place();
        focusGrid();
      }
    }
    pop.addEventListener("toggle", handle);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place);
    return () => {
      pop.removeEventListener("toggle", handle);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, []);
  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    const list = Array.from(e.currentTarget.querySelectorAll("button"));
    const idx = list.indexOf(e.target as HTMLButtonElement);
    const shifts: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -3,
      ArrowDown: 3,
    };
    if (e.key in shifts) {
      e.preventDefault();
      list[idx + shifts[e.key]]?.focus();
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      list
        .filter((b) => !b.disabled)
        .at(e.key === "Home" ? 0 : -1)
        ?.focus();
    }
  }
  return (
    <div className="month-nav">
      <div className="segmented">
        <button
          aria-label="Tháng trước"
          disabled={busy || m <= firstMonth}
          onClick={() => choose(shift(m, -1))}
        >
          <ChevronLeft />
        </button>
        <button
          disabled={busy}
          className="month-trigger"
          ref={trigger}
          aria-haspopup="dialog"
          popoverTarget="period"
          onClick={() => {
            Y(+m.slice(0, 4));
            grid(false);
          }}
        >
          Tháng {Number(m.slice(-2))}, {m.slice(0, 4)} <ChevronDown />
        </button>
        <button
          aria-label="Tháng sau"
          disabled={busy || m === maximum + "-12"}
          onClick={() => choose(shift(m, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      <button
        className="home"
        title="Tháng hiện tại"
        aria-label="Tháng hiện tại"
        disabled={busy}
        onClick={() => choose(home)}
      >
        <CalendarDays />
        <span>Tháng hiện tại</span>
      </button>
      <div
        id="period"
        className="picker"
        popover="auto"
        role="dialog"
        aria-label="Chọn tháng và năm"
        ref={popup}
      >
        <div className="row">
          <button
            aria-label={years ? "Nhóm năm trước" : "Năm trước"}
            disabled={years ? start <= minimum : year <= minimum}
            onClick={() => Y(Math.max(minimum, year - (years ? 12 : 1)))}
          >
            <ChevronLeft />
          </button>
          <button className="choose-year" onClick={() => grid(!years)}>
            {years ? start + " – " + (start + 11) : year}
            <ChevronDown />
          </button>
          <button
            aria-label={years ? "Nhóm năm sau" : "Năm sau"}
            disabled={years ? start + 12 > maximum : year >= maximum}
            onClick={() => Y(Math.min(maximum, year + (years ? 12 : 1)))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="choices" onKeyDown={navigate}>
          {Array.from({ length: 12 }, (_, i) => {
            const value = years ? String(start + i) : year + "-" + pad(i + 1);
            const selected = years ? start + i === year : value === m;
            const present = years
              ? current.startsWith(value)
              : current === value;
            return (
              <button
                key={value}
                aria-pressed={selected}
                aria-current={present ? "date" : undefined}
                disabled={
                  years
                    ? start + i < minimum || start + i > maximum
                    : value < firstMonth
                }
                onClick={() => {
                  if (years) {
                    Y(start + i);
                    grid(false);
                  } else choose(value);
                }}
              >
                {years ? value : "Tháng " + (i + 1)}
              </button>
            );
          })}
        </div>
        <button className="w-full" onClick={() => choose(home)}>
          Tháng hiện tại
        </button>
      </div>
    </div>
  );
}
