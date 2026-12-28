import { useRef, useState } from "react";
import { Clock } from "lucide-react";
import { pad } from "../shared";
import { moveInGrid, usePopover } from "./popover";
const hours = Array.from({ length: 24 }, (_, i) => pad(i)),
  minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5));
// Ô gõ số: chỉ nhận giá trị hợp lệ, rời ô thì trở về giá trị đang chọn.
function Field({
  label,
  value,
  max,
  change,
  done,
}: {
  label: string;
  value: string;
  max: number;
  change: (v: string) => void;
  done: () => void;
}) {
  const [draft, D] = useState<string>();
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      autoComplete="off"
      maxLength={2}
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, "");
        D(v);
        if (v && +v <= max) change(pad(+v));
      }}
      onBlur={() => D(undefined)}
      onKeyDown={(e) => {
        if (e.key === "Enter") done();
      }}
    />
  );
}
export function TimePicker({
  value,
  busy,
  label,
  select,
}: {
  value: string;
  busy: boolean;
  label: string;
  select: (value: string) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null);
  const [h, m] = value.split(":");
  usePopover(trigger, popup, () =>
    popup
      .current!.querySelector<HTMLButtonElement>("[aria-pressed=true]")
      ?.focus({ preventScroll: true }),
  );
  function close() {
    popup.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }
  const grid = (
    title: string,
    unit: string,
    list: string[],
    current: string,
    pick: (v: string) => void,
  ) => (
    <>
      <small>{title}</small>
      <div
        className="choices"
        role="group"
        aria-label={title}
        onKeyDown={(e) => moveInGrid(e, 6)}
      >
        {list.map((v) => (
          <button
            key={v}
            aria-label={+v + " " + unit}
            aria-pressed={v === current}
            onClick={() => pick(v)}
          >
            {v}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <>
      <button
        ref={trigger}
        className="time-trigger"
        disabled={busy}
        aria-label={label + ": " + value}
        aria-haspopup="dialog"
        popoverTarget="time"
      >
        <Clock />
        {value}
      </button>
      <div
        id="time"
        className="picker time-picker"
        popover="auto"
        role="dialog"
        aria-label={label}
        ref={popup}
      >
        <div className="time-fields">
          <Field
            label="Giờ"
            value={h}
            max={23}
            change={(v) => select(v + ":" + m)}
            done={close}
          />
          <b>:</b>
          <Field
            label="Phút"
            value={m}
            max={59}
            change={(v) => select(h + ":" + v)}
            done={close}
          />
        </div>
        {grid("Chọn giờ", "giờ", hours, h, (v) => select(v + ":" + m))}
        {grid("Chọn phút", "phút", minutes, m, (v) => select(h + ":" + v))}
        <button className="primary w-full" onClick={close}>
          Xong
        </button>
      </div>
    </>
  );
}
