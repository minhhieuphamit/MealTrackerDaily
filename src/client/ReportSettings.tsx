import { useState, useEffect } from "react";
import {
  CalendarClock,
  FileSpreadsheet,
  Image,
  History as Clock,
  Bot,
  Send,
} from "lucide-react";
import { display, today, firstMonth, settings } from "../shared";
import {
  nextDate,
  formats,
  resultLabel,
  type Preferences,
  type History,
  type HookState,
  type Outcome,
} from "../reports";
import { MonthPicker } from "./MonthPicker";
import { TimePicker } from "./TimePicker";
type Api = <T>(path: string, data?: unknown, method?: string) => Promise<T>;
type Props = { api: Api; configured: boolean };
function message(e: unknown) {
  return e instanceof Error ? e.message : "Không thể xử lý yêu cầu";
}
const labels = {
  automatic: "Tự động",
  test: "Gửi thử",
  manual: "Thủ công",
  telegram_command: "Lệnh bot",
};
const states: Record<string, string> = {
  sent: "Đã gửi",
  failed: "Thất bại",
  pending: "Đang xử lý",
  unknown: "Chưa rõ kết quả",
};
export function ReportSettings({ api, configured, m }: { m: string } & Props) {
  const [prefs, set] = useState<Preferences>(),
    [saved, commit] = useState<Preferences>();
  const [busy, B] = useState(false),
    [testMonth, M] = useState(m < firstMonth ? firstMonth : m);
  const [feedback, F] = useState(""),
    [logs, L] = useState<History[]>([]),
    [err, E] = useState("");
  function history() {
    return api<History[]>("/telegram/history")
      .then(L)
      .catch((e) => E(message(e)));
  }
  function load() {
    E("");
    void history();
    api<Preferences>("/telegram/report-settings")
      .then((v) => {
        set(v);
        commit(v);
      })
      .catch((e) => E(message(e)));
  }
  useEffect(load, []);
  const dirty = JSON.stringify(prefs) !== JSON.stringify(saved);
  async function act(test: boolean) {
    if (!prefs || busy) return;
    if (
      test &&
      !confirm(
        "Gửi thử " +
          formats(prefs).join(" và ").toUpperCase() +
          " tháng " +
          display(testMonth) +
          " đến Telegram?",
      )
    )
      return;
    B(true);
    F("");
    try {
      if (test) {
        const outcomes = await api<Outcome[]>("/telegram/send-test", {
          month: testMonth,
          options: prefs,
        });
        F(outcomes.map(resultLabel).join(" • "));
      } else {
        const value = await api<Preferences>(
          "/telegram/report-settings",
          prefs,
          "PUT",
        );
        commit(value);
        set(value);
        F("Đã lưu lịch gửi.");
      }
    } catch (e) {
      F(message(e));
    } finally {
      B(false);
      if (test) void history();
    }
  }
  function toggle(k: "enabled" | "image" | "excel", title: string) {
    const Icon = k === "image" ? Image : k === "excel" ? FileSpreadsheet : Send;
    return (
      prefs && (
        <label className="row switch">
          <span>
            <Icon />
            {title}
          </span>
          <input
            disabled={busy}
            type="checkbox"
            role="switch"
            checked={prefs[k]}
            onChange={() => {
              F("");
              set({ ...prefs, [k]: !prefs[k] });
            }}
          />
        </label>
      )
    );
  }
  return (
    <>
      <section className="stack schedule">
        <h2>
          <CalendarClock />
          Báo cáo tự động hàng tháng
        </h2>
        {err && (
          <p role="alert">
            {err} <button onClick={load}>Thử lại</button>
          </p>
        )}
        {prefs ? (
          <>
            {toggle("enabled", "Bật gửi hàng tháng")}
            <div className="stack line">
              {toggle("image", "Báo cáo ảnh PNG")}
              {toggle("excel", "Báo cáo Excel")}
            </div>
            <div className="row line">
              Giờ gửi ngày 01
              <TimePicker
                label="Giờ gửi ngày 01"
                value={prefs.time}
                busy={busy}
                select={(time) => {
                  set({ ...prefs, time });
                  F("");
                }}
              />
            </div>
            <small>Giờ Việt Nam (UTC+7) · Báo cáo tháng vừa kết thúc</small>
            {!formats(prefs).length && prefs.enabled && (
              <p role="alert">Chọn ít nhất một định dạng để bật gửi tự động.</p>
            )}
            <div className="next-run">
              {!configured ? (
                "Chưa thể gửi khi chưa kết nối bot."
              ) : !prefs.enabled ? (
                "Đã tắt lịch tự động"
              ) : prefs.time && formats(prefs).length ? (
                <>
                  {dirty ? "Sau khi lưu" : "Lần gửi tiếp theo"}{" "}
                  <b>
                    {prefs.time} · {display(nextDate(prefs.time))}
                  </b>
                </>
              ) : (
                "Chưa đủ thông tin"
              )}
            </div>
            <button
              className="primary"
              disabled={
                busy || !prefs.time || (!formats(prefs).length && prefs.enabled)
              }
              onClick={() => act(false)}
            >
              Lưu lịch gửi
            </button>
            <div className="stack line">
              <b>Gửi thử theo định dạng đang chọn</b>
              <MonthPicker now={today()} m={testMonth} select={M} busy={busy} />
              <button
                disabled={
                  !configured || busy || !formats(prefs).length || !prefs.time
                }
                onClick={() => act(true)}
              >
                Gửi thử báo cáo
              </button>
            </div>
            <div role="status" hidden={!feedback && !busy}>
              {busy ? "Đang xử lý…" : feedback}
            </div>
          </>
        ) : (
          !err && "Đang tải…"
        )}
      </section>
      <section className="stack">
        <div className="row">
          <h2>
            <Clock />
            Lịch sử gửi
          </h2>
          <button onClick={history}>Làm mới</button>
        </div>
        {!logs.length ? (
          <small>Chưa có báo cáo nào được gửi.</small>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="line">
              <div className="row flex-wrap">
                <b>
                  {display(log.report_month)} ·{" "}
                  {log.report_format.toUpperCase()}
                </b>
                <span className={log.status === "sent" ? "ok" : "issue"}>
                  {states[log.status]}
                </span>
              </div>
              <small>
                {labels[log.notification_type]} ·{" "}
                {new Date(
                  (log.sent_at || log.created_at).replace(" ", "T") + "Z",
                ).toLocaleString("vi-VN", { timeZone: settings.timezone })}
              </small>
              {log.error_message && <p>{log.error_message}</p>}
            </div>
          ))
        )}
      </section>
    </>
  );
}
export function BotControls({ configured, api }: Props) {
  const [status, S] = useState<HookState>(),
    [info, I] = useState(""),
    [busy, B] = useState(false);
  async function action(name: string) {
    if (
      name === "remove-webhook" &&
      !confirm("Tắt nhận lệnh trên Telegram? Lịch gửi tự động vẫn được giữ.")
    )
      return;
    if (
      name === "setup-webhook" &&
      !confirm(
        "Kết nối bot với website này để nhận lệnh? Khi webhook hoạt động, tìm Chat ID bằng /start sẽ tạm dừng.",
      )
    )
      return;
    B(true);
    I("");
    try {
      S(
        await api<HookState>(
          "/telegram/" + name,
          name === "webhook-status" ? undefined : {},
        ),
      );
      if (name === "sync-commands") I("Đã đồng bộ menu lệnh.");
    } catch (e) {
      I(message(e));
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (configured) void action("webhook-status");
  }, [configured]);
  if (!configured) return null;
  return (
    <section className="stack">
      <h2>
        <Bot />
        Nhận lệnh Telegram
      </h2>
      <p>
        Webhook ·{" "}
        {status?.foreign
          ? "Bot đang dùng webhook khác"
          : status?.active
            ? "Đang hoạt động"
            : status
              ? "Chưa bật"
              : "Chưa xác định"}
      </p>
      {status?.failed && (
        <small>
          Telegram ghi nhận lỗi chuyển tiếp gần đây. Kiểm tra lại kết nối.
        </small>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => action("webhook-status")}>
          Kiểm tra webhook
        </button>
        <button
          disabled={busy || status?.foreign}
          onClick={() =>
            action(status?.active ? "remove-webhook" : "setup-webhook")
          }
        >
          {status?.active ? "Tắt webhook" : "Kích hoạt webhook"}
        </button>
        <button
          disabled={busy || status?.foreign}
          onClick={() => action("sync-commands")}
        >
          Đồng bộ menu lệnh
        </button>
      </div>
      <small>
        Dùng /start, /baocao, /thangnay, /thangtruoc, /excel hoặc /help. Ví dụ
        /baocao 12/2026.
      </small>
      {status?.active && (
        <small>
          Muốn tìm lại Chat ID bằng /start, hãy tắt webhook rồi bật lại sau khi
          lưu.
        </small>
      )}
      <p role="status" hidden={!info && !busy}>
        {busy ? "Đang kiểm tra…" : info}
      </p>
    </section>
  );
}
