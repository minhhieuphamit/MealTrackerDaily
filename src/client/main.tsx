import { BotControls, ReportSettings } from "./ReportSettings";
import { TelegramForm } from "./TelegramForm";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  LayoutDashboard,
  ChartColumn,
  FileText,
  Settings,
  LogOut,
  ArrowRight,
  Send,
} from "lucide-react";
import {
  today,
  summary,
  firstMonth,
  notTracked,
  settings,
  start,
  type YearRow,
  display,
  money,
  price,
  type Meal,
  type Telegram,
} from "../shared";
import { Calendar, type Save } from "./Calendar";
import { Cards, Year, Monthly, Ratio } from "./Reports";
import { MonthPicker } from "./MonthPicker";
import "./style.css";
const titles = ["Tổng quan", "Báo cáo tháng", "Thống kê năm", "Cài đặt"];
const icons = [LayoutDashboard, FileText, ChartColumn, Settings];
const brand = (
  <h2 className="brand">
    <img src="/bowl-192.png" width="40" height="40" alt="" />
    Meal Tracker
  </h2>
);
type Data = { days: Meal[]; rows: YearRow[]; tg?: Telegram };
function initialMonth() {
  const query = new URLSearchParams(location.search).get("month");
  if (query && /^[12]\d{3}-(0[1-9]|1[012])$/.test(query)) return query;
  return today().slice(0, 7) < firstMonth ? firstMonth : today().slice(0, 7);
}
function App() {
  const [now, N] = useState(today()),
    [m, setMonth] = useState(initialMonth),
    [page, P] = useState(0),
    [auth, U] = useState<boolean>(),
    [busy, B] = useState(false),
    [msg, T] = useState(""),
    [data, D] = useState<Data>(),
    [error, F] = useState(""),
    [online, O] = useState(navigator.onLine),
    [dark, H] = useState(document.documentElement.classList.contains("dark")),
    [version, V] = useState(0);
  function M(value: string) {
    if (value < firstMonth) return;
    setMonth(value);
    if (location.search) history.replaceState(null, "", location.pathname);
  }
  const timer = useRef(0);
  function notify(v: string) {
    T(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => T(""), 4200);
  }
  function theme() {
    H(!dark);
    document.documentElement.classList.toggle("dark", !dark);
    localStorage.theme = dark ? "light" : "dark";
  }
  function logout() {
    U(false);
    D(undefined);
    P(0);
    setMonth(initialMonth());
  }
  async function api<T>(
    path: string,
    body?: unknown,
    method = body === undefined ? "GET" : "POST",
  ): Promise<T> {
    if (!navigator.onLine) throw Error("Mất kết nối mạng");
    const res = await fetch("/api" + path, {
      method,
      headers: { "X-Meal": "1", "Content-Type": "application/json" },
      body: body == null ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(
        path === "/telegram/send-test" ? 80000 : 40000,
      ),
    });
    if (res.status === 401) logout();
    const json = (await res.json().catch(() => {
      throw Error("Máy chủ không phản hồi đúng định dạng");
    })) as { data: T; error?: { message: string } };
    if (!res.ok) throw Error(json.error?.message || "Lỗi máy chủ");
    return json.data;
  }
  useEffect(() => {
    function update() {
      O(navigator.onLine);
      N(today());
      if (navigator.onLine) V((x) => x + 1);
    }
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const clock = setInterval(() => N(today()), 60000);
    return () => {
      clearInterval(clock);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const y = m.slice(0, 4);
  useEffect(() => {
    let active = true;
    F("");
    if (auth === undefined)
      api("/auth/session")
        .then(() => U(true))
        .catch(() => U(false));
    else if (auth) {
      D(undefined);
      if (m < firstMonth && page !== 3) {
        F(notTracked());
        return;
      }
      const request: Promise<Data> =
        page === 3
          ? Promise.all([
              api<Telegram>("/telegram/status"),
              api("/settings"),
            ]).then(([tg]) => ({
              tg,
              days: [],
              rows: [],
            }))
          : Promise.all([
              api<Meal[]>("/meals?month=" + m),
              page === 1
                ? Promise.resolve([])
                : api<Data["rows"]>("/reports/yearly?year=" + y),
            ]).then(([days, rows]) => ({ days, rows }));
      request
        .then((v) => {
          if (active) D(v);
        })
        .catch((e) => {
          if (active) F(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [auth, m, page, version, y, now]);
  const save: Save = async (path, body, method) => {
    B(true);
    try {
      await api(path, body, method);
      if (path.endsWith("/login")) {
        U(true);
        M(initialMonth());
      } else if (path.endsWith("/logout")) logout();
      else {
        notify(
          path.endsWith("/test")
            ? "Kết nối thành công"
            : path.endsWith("/send-report")
              ? "Đã gửi báo cáo"
              : "Đã lưu thay đổi",
        );
        V((x) => x + 1);
      }
      return true;
    } catch (e) {
      const text =
        e instanceof TypeError || e instanceof DOMException
          ? "Chưa thể xác nhận kết quả. Kiểm tra kết nối và tải lại."
          : e instanceof Error
            ? e.message
            : "Có lỗi xảy ra";
      if (document.querySelector("dialog[open]")) alert(text);
      else notify(text);
      return false;
    } finally {
      B(false);
    }
  };
  const send = (until?: string) => {
    const period = until ? "đến " + display(until) : "tháng " + display(m);
    if (confirm("Gửi ảnh PNG " + period + " qua Telegram?"))
      save("/telegram/send-report", { month: m, until });
  };
  const toggle = (
    <button
      type="button"
      title="Đổi giao diện"
      aria-label="Đổi giao diện"
      onClick={theme}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
  const loading = (
    <section className="animate-pulse h-60">
      Đang tải…
      <div className="mt-5 rounded-xl h-28 bg-gray-400/20" />
    </section>
  );
  const s = data && summary(data.days, now);
  return (
    <>
      {(!online || msg) && (
        <div className="toast" role="status">
          {online ? msg : "Mất mạng · Không thể lưu"}
        </div>
      )}
      {auth === undefined ? (
        loading
      ) : !auth ? (
        <main className="login">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save("/auth/login", {
                password: new FormData(e.currentTarget).get("password"),
              });
            }}
            className="stack"
          >
            <div className="row">
              {brand}
              {toggle}
            </div>
            <h1>Đăng nhập</h1>
            <p>Nhập mật khẩu để mở lịch ăn của bạn.</p>
            <label htmlFor="password">Mật khẩu</label>
            <input
              id="password"
              name="password"
              required
              type="password"
              autoComplete="current-password"
              placeholder="Nhập mật khẩu"
            />
            <button className="primary" disabled={busy || !online}>
              {busy ? "Đang kiểm tra…" : "Đăng nhập"}
              <ArrowRight />
            </button>
          </form>
        </main>
      ) : (
        <>
          <aside>
            {brand}
            <nav>
              {icons.map((Icon, i) => (
                <button
                  key={i}
                  disabled={busy}
                  aria-current={page === i ? "page" : undefined}
                  className={page === i ? "active" : ""}
                  onClick={() => P(i)}
                >
                  <Icon />
                  {titles[i]}
                </button>
              ))}
            </nav>
            <div className="mt-auto">
              <small>Đơn giá mỗi bữa</small>
              <h2>{money(price)}</h2>
            </div>
          </aside>
          <main className="app stack">
            <header className="row">
              <h1 className="page-title">
                <img
                  className="mobile-logo"
                  src="/bowl-192.png"
                  alt=""
                  width="32"
                  height="32"
                />
                {titles[page]}
              </h1>
              {page !== 3 && (
                <MonthPicker
                  m={m < firstMonth ? firstMonth : m}
                  now={now}
                  busy={busy}
                  select={M}
                />
              )}
              <div className="flex gap-2">
                {toggle}
                <button
                  disabled={busy}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                  onClick={() => save("/auth/logout", {})}
                >
                  <LogOut />
                </button>
              </div>
            </header>
            {error ? (
              <section>
                {error}
                {m < firstMonth ? (
                  <button onClick={() => M(firstMonth)}>
                    Mở tháng {display(firstMonth)}
                  </button>
                ) : (
                  <button onClick={() => V((x) => x + 1)}>Thử lại</button>
                )}
              </section>
            ) : !data || !s ? (
              loading
            ) : page === 3 ? (
              data.tg && (
                <div className="settings">
                  <div className="stack min-w-0">
                    <section className="stack">
                      <h2>Thông tin theo dõi</h2>
                      <div className="row line">
                        Đơn giá mỗi bữa<b>{money(price)}</b>
                      </div>
                      <div className="row line">
                        Bắt đầu quản lý<b>{display(start)}</b>
                      </div>
                      <div className="row line">
                        Múi giờ<b>{settings.timezone}</b>
                      </div>
                      <div className="row line">
                        Giao diện
                        <button onClick={theme}>
                          {dark ? <Moon /> : <Sun />}
                          {dark ? "Tối" : "Sáng"}
                        </button>
                      </div>
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() => save("/auth/logout", {})}
                      >
                        <LogOut />
                        Đăng xuất
                      </button>
                    </section>
                    <ReportSettings
                      api={api}
                      m={m}
                      configured={data.tg.configured}
                    />
                  </div>
                  <div className="stack min-w-0">
                    <BotControls api={api} configured={data.tg.configured} />
                    <section className="stack">
                      <h2>
                        <Send />
                        Telegram
                      </h2>
                      <p>
                        {data.tg.configured
                          ? "Đã cấu hình · " +
                            (data.tg.source === "saved"
                              ? "Ứng dụng"
                              : "Workers Secrets")
                          : data.tg.source === "locked"
                            ? "Không mở được cấu hình cũ. Nhập lại token và Chat ID."
                            : "Chưa cấu hình"}
                      </p>
                      <p>
                        Lần gửi thành công gần nhất ·{" "}
                        {data.tg.last
                          ? new Date(
                              data.tg.last.replace(" ", "T") + "Z",
                            ).toLocaleString("vi-VN", {
                              timeZone: settings.timezone,
                            })
                          : "Chưa gửi"}
                      </p>

                      {data.tg.configured && (
                        <>
                          <button
                            disabled={busy || !data.tg.configured}
                            onClick={() => save("/telegram/test", {})}
                          >
                            Kiểm tra kết nối
                          </button>
                          <button
                            disabled={
                              busy || !data.tg.configured || m < firstMonth
                            }
                            className="primary"
                            onClick={() => send()}
                          >
                            Gửi ảnh tháng {display(m)}
                          </button>
                        </>
                      )}
                      <TelegramForm
                        tg={data.tg}
                        busy={busy}
                        api={api}
                        save={save}
                      />
                    </section>
                  </div>
                </div>
              )
            ) : data.days.length === 0 || !data.days[0].date.startsWith(m) ? (
              loading
            ) : (
              <>
                {page !== 2 && <Cards s={s} past={m < now.slice(0, 7)} />}
                {page === 0 && (
                  <Calendar
                    key={m}
                    days={data.days}
                    now={now}
                    save={save}
                    busy={busy}
                  />
                )}
                {page === 1 && (
                  <Monthly
                    key={m}
                    now={now}
                    days={data.days}
                    notify={notify}
                    send={send}
                    busy={busy}
                  />
                )}
                {page !== 1 && (
                  <div className={page === 0 ? "charts" : ""}>
                    <Year
                      rows={data.rows}
                      m={m}
                      full={page === 2}
                      select={(v) => {
                        if (!busy) {
                          M(v);
                          P(0);
                          window.scrollTo(0, 0);
                        }
                      }}
                    />
                    {page === 0 && <Ratio s={s} />}
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Không thể bật chế độ ngoại tuyến"));
