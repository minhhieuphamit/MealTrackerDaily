import { randomBytes, pbkdf2Sync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { emitKeypressEvents } from "node:readline";
const input = process.stdin;
if (!input.isTTY) throw Error("Chạy trong terminal tương tác");
const production = process.argv.includes("--production");
let first;
if (production) process.title = "Meal Tracker - Dat mat khau production";
emitKeypressEvents(input);
input.setRawMode(true);
console.log("Nhập mật khẩu cá nhân (ít nhất 12 ký tự, ẩn khi nhập)");
let pass = "";
input.on("keypress", (str, key) => {
  if (key.ctrl && key.name === "c") process.exit(1);
  if (key.name === "backspace") pass = Array.from(pass).slice(0, -1).join("");
  else if (key.name === "return") {
    if (production) {
      if (pass.length < 12 || pass.length > 256 || (first && first !== pass)) {
        console.log(
          "Mật khẩu phải dài 12–256 ký tự và trùng nhau. Nhập lại từ đầu:",
        );
        first = undefined;
        pass = "";
        return;
      }
      if (!first) {
        first = pass;
        pass = "";
        console.log("Nhập lại mật khẩu để xác nhận rồi nhấn Enter:");
        return;
      }
    }
    input.setRawMode(false);
    input.pause();
    if (pass.length < 12 || pass.length > 256) throw Error("Cần 12–256 ký tự");
    const salt = randomBytes(16).toString("hex");
    const hash = pbkdf2Sync(pass, salt, 100000, 32, "sha256").toString(
      "base64",
    );
    const vars =
      'APP_PASSWORD_HASH="100000:' +
      salt +
      ":" +
      hash +
      '"\nSESSION_SECRET="' +
      randomBytes(32).toString("hex") +
      '"\n';
    if (production) {
      writeFileSync(".env.production.secrets", vars, {
        flag: "wx",
        mode: 0o600,
      });
      console.log("Đã tạo thông tin đăng nhập.");
    } else if (process.argv.includes("--local")) {
      writeFileSync(".dev.vars", vars, { flag: "wx", mode: 0o600 });
      console.log("Đã tạo .dev.vars");
    } else console.log(vars);
  } else if (str && !key.ctrl && !key.meta) pass += str;
});
