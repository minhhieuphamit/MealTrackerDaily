import { useEffect, useRef, useState } from "react";
import { Search, Save as SaveIcon } from "lucide-react";
import type { Telegram } from "../shared";
import type { Save } from "./Calendar";

type Bot = { username: string; code: string };
type Chat = { name: string; id: string };
export function TelegramForm({
  tg,
  api,
  save,
  busy,
}: {
  tg: Telegram;
  api: <T>(path: string, body: unknown) => Promise<T>;
  save: Save;
  busy: boolean;
}) {
  const [token, setToken] = useState("");
  const [id, setId] = useState(tg.chatId ?? "");
  const [bot, setBot] = useState<Bot>();
  const [matches, setMatches] = useState<Chat[]>([]);
  const [hint, setHint] = useState("");
  const [pending, wait] = useState(false);
  const link = useRef<HTMLAnchorElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    function onReturn() {
      if (!returning.current || !bot || document.hidden) return;
      returning.current = false;
      void check("discover", bot.code);
    }
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  });
  const disabled = busy || pending;
  const credentials = { token: token.trim() || undefined };
  const canCheck = !!credentials.token || tg.hasToken;
  async function check(action: "bot" | "discover", code?: string) {
    if (disabled) return;
    if (
      credentials.token &&
      !/^\d{5,20}:[A-Za-z0-9_-]{25,100}$/.test(credentials.token)
    ) {
      setHint("Bot Token không đúng định dạng. Hãy sao chép lại từ BotFather.");
      return;
    }
    returning.current = false;
    wait(true);
    setHint("");
    setMatches([]);
    try {
      if (action === "bot") {
        const next = await api<Bot>("/telegram/bot", credentials);
        setBot(next);
        requestAnimationFrame(() => link.current?.focus());
      } else {
        const list = await api<Chat[]>("/telegram/discover", {
          ...credentials,
          code,
        });
        setMatches(list);
        if (code && list.length === 1) setId(list[0].id);
        setHint(
          list.length
            ? "Chọn đúng tài khoản của bạn rồi bấm Lưu cấu hình."
            : "Chưa tìm thấy. Bấm Start trên bot rồi thử lại trong 10 phút. Nếu bot đang dùng webhook, hãy nhập Chat ID thủ công.",
        );
      }
    } catch (e) {
      setHint(e instanceof Error ? e.message : "Không thể tra cứu bot");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="bot-form stack line">
      <h2>{tg.configured ? "Cập nhật bot" : "Thiết lập bot"}</h2>
      <label>
        Bot Token
        <input
          maxLength={121}
          type="password"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          placeholder={
            tg.hasToken
              ? "Đã lưu · để trống để giữ token"
              : "Token do @BotFather cấp"
          }
          value={token}
          onChange={(e) => {
            returning.current = false;
            setToken(e.target.value);
            setBot(undefined);
            setMatches([]);
            setHint("");
            setId("");
          }}
        />
      </label>
      <small>
        Dùng bot riêng tạo qua @BotFather. Token được mã hóa khi lưu.
      </small>
      <button disabled={disabled || !canCheck} onClick={() => check("bot")}>
        Kết nối bot
      </button>
      {bot && (
        <div className="hint stack">
          <a
            onClick={() => {
              returning.current = true;
            }}
            ref={link}
            href={"https://t.me/" + bot.username + "?start=" + bot.code}
            target="_blank"
            rel="noreferrer"
          >
            Mở @{bot.username} trên Telegram ↗
          </a>
          <p>
            Bấm Start trong Telegram. Khi bạn quay lại, ứng dụng sẽ tự tìm Chat
            ID một lần.
          </p>
          <button
            disabled={disabled}
            onClick={() => check("discover", bot.code)}
          >
            <Search />
            Tìm Chat ID theo liên kết
          </button>
        </div>
      )}
      <button
        disabled={disabled || !canCheck}
        onClick={() => check("discover")}
      >
        <Search />
        Tìm Chat ID từ /start
      </button>
      <small>
        Dùng khi bạn đã bấm Start trực tiếp trên bot trong 10 phút qua.
      </small>
      <div role="status" hidden={!pending && !hint}>
        {pending ? "Đang kiểm tra Telegram…" : hint}
      </div>
      {matches.map((chat) => (
        <button
          key={chat.id}
          className={id === chat.id ? "primary" : ""}
          aria-pressed={id === chat.id}
          onClick={() => setId(chat.id)}
        >
          {chat.name} · {chat.id}
        </button>
      ))}
      <label>
        Chat ID
        <input
          disabled={disabled}
          placeholder="Chọn kết quả ở trên hoặc nhập ID"
          value={id}
          onChange={(e) => setId(e.target.value)}
        />
      </label>
      <button
        className="primary"
        disabled={disabled || !canCheck || !id.trim()}
        onClick={() => {
          if (confirm("Gửi các báo cáo sau này đến Chat ID " + id.trim() + "?"))
            save("/telegram/configure", { ...credentials, chatId: id.trim() });
        }}
      >
        <SaveIcon />
        Lưu cấu hình
      </button>
    </div>
  );
}
