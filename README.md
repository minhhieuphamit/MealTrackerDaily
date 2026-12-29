# Meal Tracker

Theo dõi bữa trưa, bữa tối và tiền ăn theo tháng. Ứng dụng tính riêng chi phí đến hôm nay và dự kiến cả tháng theo giờ Việt Nam (UTC+7). Lịch bắt đầu từ tháng 12/2026 và không tự trừ ngày lễ.

[Chạy trên máy](#local) · [Telegram](#telegram) · [Triển khai](#deploy) · [CI/CD và sao lưu](#ci)

## Sử dụng

- Lịch mặc định điền sẵn cả tháng: thứ 2 đến thứ 6 ăn tối, thứ 7 và chủ nhật cả hai bữa.
- Bấm ngày để đổi bữa hoặc thêm ghi chú. Chọn nhiều hỗ trợ bấm từng ngày và chọn khoảng trong cùng tháng. Cập nhật nhiều ngày giữ ghi chú. Khôi phục xóa cả ghi chú. Đặt lại tháng yêu cầu xác nhận.
- Bấm tiêu đề tháng để mở lưới, bấm năm để chọn nhanh năm. Dùng phím mũi tên, Home, End, Enter hoặc Escape. Bấm cột biểu đồ để mở tháng tương ứng.
- Báo cáo tháng cho phép sao chép, tải Excel, chọn nền PNG và gửi Telegram. Hai nhóm chỉ trưa và chỉ tối là chi tiết của nhóm một bữa. Trong Excel, 1 nghĩa là có ăn, 0 là không. Trình duyệt tạo file tải xuống. Worker tạo file gửi Telegram.
- Trên HTTPS hoặc localhost, dùng chức năng cài ứng dụng của Chrome hoặc Edge, hoặc Chia sẻ → Thêm vào màn hình chính trên iOS. Cache chỉ chứa giao diện tĩnh. Khi mất mạng không thể đăng nhập hoặc ghi dữ liệu. Sau khi mở lại offline sẽ không thấy lịch riêng tư. Khi có bản cập nhật, ứng dụng có thể nhận phiên bản mới mà không cần đóng tất cả các tab.

<a id="telegram"></a>
## Báo cáo Telegram

Trong Báo cáo tháng, chọn **Đến hôm nay** để chỉ tính từ ngày 1 đến hết ngày hiện tại theo giờ Việt Nam. Phạm vi này áp dụng cho sao chép, PNG, Excel và gửi ảnh qua Telegram. **Cả tháng** vẫn bao gồm dự kiến. Hai lựa chọn xuất hiện khi tháng hiện tại còn ngày tương lai.

Trên bot, dùng `/denhomnay` để lấy ảnh hoặc `/excelhomnay` để lấy Excel. Gõ `/start` để mở các nút mới. Đồng bộ lệnh trong cài đặt Telegram để cập nhật danh sách gợi ý. Lịch tự động vẫn gửi đầy đủ tháng trước.

1. Mở [BotFather](https://t.me/BotFather), gửi /newbot, chọn tên và username theo hướng dẫn. Lưu token riêng tư. Mở cuộc trò chuyện với bot vừa tạo, nhấn Start rồi gửi một tin riêng.
2. Vào Cài đặt → Telegram. Dán Bot Token, bấm Kết nối bot, mở liên kết hiện ra và bấm Start. Quay lại để ứng dụng tìm Chat ID. Chọn đúng tài khoản, Lưu cấu hình và kiểm tra kết nối. Nếu đã bấm Start trực tiếp trên bot, dùng Tìm Chat ID từ /start trong vòng 10 phút.

3. Kích hoạt webhook để nhận lệnh từ chat đã liên kết. Cấu hình trên giao diện được ưu tiên hơn TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID trong Workers Secrets.

Trong Cài đặt → Telegram, chọn gửi tự động, bật ảnh PNG hoặc Excel hoặc cả hai, chọn giờ và phút rồi lưu. Mặc định gửi cả hai lúc 08:00 ngày 1 theo giờ Việt Nam, cho tháng vừa kết thúc. Ảnh gửi trước, Excel gửi sau 1 phút. Nếu đã qua giờ, lịch mới áp dụng từ lần tiếp theo. Kiểm tra lịch sử trước khi gửi lại thủ công.

- `/start` và `/help` mở menu trong chat đã liên kết.
- `/thangnay`, `/thangtruoc` và `/baocao 12/2026` gửi ảnh.
- `/excel 12/2026` gửi bảng tính. Có thể bỏ tháng để lấy tháng hiện tại.
- Gửi Telegram ở báo cáo web chỉ gửi ảnh. Gửi thử trong cài đặt sẽ gửi thật sau xác nhận.
- Để tìm lại Chat ID bằng /start, tắt webhook trước khi dò, sau đó kích hoạt lại. Nếu đổi SESSION_SECRET, lưu lại token và đăng ký lại webhook. Không chia sẻ token trong log hoặc Git.

[Ảnh mẫu](docs/v3/server-report.png) · [Cài đặt](docs/v3/telegram.png)

Worker mã hóa cấu hình Telegram bằng khóa dẫn xuất từ SESSION_SECRET. Khi nâng cấp, giữ nguyên khóa này và D1 hiện có. Nếu không giải mã được cấu hình, Worker dừng gửi.

<a id="local"></a>
## Chạy trên máy

1. Cài [Node.js 24 LTS](https://nodejs.org/) kèm npm. Mở terminal trong thư mục chứa package.json. Trên PowerShell nếu chính sách chặn npm.ps1, dùng npm.cmd và npx.cmd.
2. Kiểm tra công cụ và cài gói. Dùng `npm install` cho lần thiết lập hoặc `npm ci` để cài đúng lockfile.
3. Có thể chạy hoàn toàn local trước khi đăng nhập Cloudflare. Nếu đã tạo D1 thật, cập nhật ID trước khi chạy migration local. Đổi ID có thể làm Wrangler chọn một kho local mới.

```sh
node -v
npm ci
npm run db:migrate:local
npm run hash -- --local
npm run dev
```

Nhập mật khẩu riêng dài 12–256 ký tự trong terminal tương tác. Script sử dụng PBKDF2-SHA256, 100.000 vòng, salt ngẫu nhiên 16 byte và tạo khóa ký 32 byte độc lập. Chế độ --local tạo .dev.vars và từ chối ghi đè. Nếu đã có file, chạy `npm run hash` rồi chép hai giá trị vào file theo .dev.vars.example. Không chia sẻ đầu ra, không thêm các tệp này vào Git. Để đổi mật khẩu và vô hiệu hóa mọi phiên, thay cả hai giá trị.

Mở URL Wrangler in ra, thường là http://localhost:8787. Lệnh dev build trước khi chạy Wrangler. Khi sửa React hoặc tài nguyên tĩnh, chạy lại build và tải lại trang. Service Worker mới tự tiếp quản và tải lại các tab đang mở. Dùng Ctrl+C để dừng.

**Mẫu tùy chọn** — `npm run seed` xóa các ngoại lệ và ghi chú tháng 12/2026 của D1 local rồi thay bằng dữ liệu mẫu. Chỉ chạy nếu chấp nhận thay dữ liệu tháng này. Deploy không gọi seed. Sáu ngày không ăn là 01, 11, 18, 19, 20 và 26. Kết quả là 5 bữa trưa, 25 bữa tối, 30 bữa, 900.000đ so với 1.170.000đ mặc định.

## Kiểm tra

```sh
npm run typecheck
npm run lint
npm test
npm run test:browser
npm run build
npx wrangler deploy --dry-run
```

Vitest dùng D1 tạm của Miniflare và giả lập phản hồi Telegram để không gửi tin thật. Bài kiểm thử Edge dùng Worker được bundle bằng esbuild, D1 tạm và mật khẩu ngẫu nhiên. Cần Microsoft Edge, hoặc đặt BROWSER_CHANNEL=chrome nếu máy có Google Chrome. Trình duyệt kiểm tra lưu qua tải lại, bảy kích thước 360–1920 px, clipboard, cấu trúc và công thức XLSX, kích thước PNG hai nền, đổi theme, offline, cache và đăng xuất. HTTP 401 khi chưa đăng nhập là bình thường. Miniflare 4 là phụ thuộc dành riêng cho tests, Wrangler dùng runtime đi kèm CLI.

Dùng npm run test:browser để kiểm tra giao diện và Telegram giả lập trên máy. Nếu đổi mẫu ảnh, chạy node scripts/report-art.mjs và kiểm tra lại art.json. Số đo từ scripts/benchmark.mjs chỉ phản ánh Node trên máy chạy thử.

<a id="deploy"></a>
## Triển khai lần đầu trên Cloudflare

Chỉ thực hiện khi muốn tác động đến tài khoản thật. Kiểm tra đúng tài khoản và tên Worker trước khi chạy các lệnh remote. Dùng tên riêng nếu đã có Worker meal-tracker.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 create meal-tracker
```

Với bản cài mới, thay database_id trong wrangler.jsonc bằng ID vừa nhận. Giữ đúng một phần tử d1_databases, binding DB, database_name meal-tracker. Nếu Wrangler đề nghị thêm binding thứ hai, bỏ qua và cập nhật phần tử hiện có. Chạy lại migration local và kiểm thử với cấu hình mới.

### Secrets và phát hành

Chạy `npm run hash` trong terminal riêng để tạo cặp giá trị mới cho production. Tạo file .env.production.secrets ở thư mục gốc, chỉ chứa APP_PASSWORD_HASH và SESSION_SECRET theo đầu ra. Nếu dùng Telegram, thêm hai biến Telegram theo mẫu .dev.vars.example. File .env* đã được loại khỏi Git. Không đặt trong public, không dùng tiền tố VITE_, không lưu mật khẩu gốc. Kiểm tra không có biến môi trường trùng tên ghi đè các giá trị này.

```sh
npm run db:migrate:remote
npm run build
npx wrangler deploy --dry-run
npm run deploy -- --secrets-file .env.production.secrets
```

Lệnh cuối build lại rồi nạp secrets cùng phiên bản Worker. Sau khi xác nhận thành công, bảo quản secrets trong trình quản lý mật khẩu và gỡ file tạm khỏi máy. Có thể thay từng giá trị sau này qua `npx wrangler secret put SESSION_SECRET`, tương tự với APP_PASSWORD_HASH, TELEGRAM_BOT_TOKEN và TELEGRAM_CHAT_ID. Bỏ qua tên biến trong lần deploy sau không xóa secret cũ. Thay đổi Workers Secrets của Telegram chỉ ảnh hưởng cấu hình dự phòng.

Mở địa chỉ HTTPS của Worker. Kiểm tra /api/health trả JSON, đăng nhập, thay đổi một ngày, tải lại rồi khôi phục. Trong Cài đặt, Kiểm tra kết nối gọi getChat. Gửi thử một báo cáo đã xác nhận và đối chiếu tin nhắn cùng thời điểm gửi gần nhất. getChat riêng lẻ chưa chứng minh bot có thể gửi tin.

<a id="ci"></a>
## CI/CD và sao lưu

[Workflow](.github/workflows/worker.yml) · [Lịch sử chạy trên GitHub Actions](https://github.com/minhhieuphamit/MealTrackerDaily/actions)

GitHub Actions chạy kiểm tra trên pull request. Push vào main hoặc Run workflow trên main sẽ deploy sau khi kiểm tra thành công. Đặt biến CLOUDFLARE_ACCOUNT_ID và secret CLOUDFLARE_API_TOKEN có quyền Workers Scripts Edit và D1 Edit trong Settings → Secrets and variables → Actions. Pipeline không chạy seed và không thay secrets của Worker.

Khi kiểm tra, pipeline chạy toàn bộ migration trên một D1 local trống. Khi deploy, pipeline ghi điểm khôi phục D1 vào log, áp dụng các migration còn thiếu lên production rồi mới deploy Worker. Nếu migration lỗi, Worker cũ được giữ nguyên. Worker cũ vẫn chạy trên schema mới trong lúc chờ deploy, nên migration phải tương thích ngược. Thêm bảng hoặc cột trước, xóa hay đổi tên ở lần phát hành sau.

Trước khi thay đổi schema, kiểm tra tài khoản và xuất D1 bằng PowerShell. Thư mục backups đã được loại khỏi Git. Giữ bản sao ở nơi riêng tư.

```powershell
npx wrangler whoami
New-Item -ItemType Directory -Force backups | Out-Null
$stamp = Get-Date -Format yyyyMMdd-HHmmss
npx wrangler d1 export DB --remote --output "backups/meal-$stamp.sql"
```

Để phục hồi, lấy bookmark trong log của bước migration rồi chạy `npx wrangler d1 time-travel restore DB --bookmark=<bookmark>`. Lệnh này ghi đè toàn bộ D1, mọi thay đổi sau thời điểm đó sẽ mất. Time Travel chỉ giữ lịch sử trong thời gian giới hạn theo gói Cloudflare. Với thay đổi lớn, vẫn nên tự xuất bản sao lưu vào backups trước khi merge.

### Cập nhật thủ công

Thêm migration mới theo thứ tự và giữ nguyên các migration đã áp dụng. Chạy `npm ci`, `npm run db:migrate:local` và các bước kiểm tra. Sau khi sao lưu, chạy `npm run db:migrate:remote` rồi `npm run deploy`. Kiểm tra `/api/health`, đăng nhập, lịch Cron và kết nối Telegram. Không chạy seed trên production.

### Cron và vận hành

Worker kiểm tra lịch theo phút và tính ngày gửi theo giờ Việt Nam. Truy vấn sau hiển thị 10 lần gửi gần nhất.

```sh
npx wrangler d1 execute DB --remote --command "SELECT report_month, notification_type, report_format, status, attempt_count, sent_at, error_message FROM notification_logs ORDER BY id DESC LIMIT 10"
```

Mỗi tháng chỉ có một khóa automatic cho từng định dạng. Chỉ thử lại với phản hồi từ chối rõ ràng có thể khắc phục (429 hoặc 5xx với JSON ok=false và thời gian chờ tối đa 5 giây), tổng cộng tối đa ba lần. Timeout sau 7 giây, lỗi mạng hoặc phản hồi không đọc được được đánh dấu unknown. Nếu Worker dừng đột ngột, bản ghi có thể ở pending. Cron lặp không gửi lại các trạng thái này. Kiểm tra cuộc trò chuyện trước khi quyết định gửi thủ công. Gửi thủ công tạo bản ghi manual riêng và không hủy lịch tự động. Thời gian lưu ở D1 là UTC.

## Kiến trúc và giới hạn

- src/shared.ts định nghĩa giá, tính lịch, thống kê và nội dung gửi. src/client chứa React, Tailwind, SVG, biểu đồ CSS và các module xuất động. src/server/index.ts định tuyến Hono, Zod và xác thực. store.ts truy vấn D1 bằng tham số. telegram.ts xử lý gửi và Cron.
- migrations chứa schema. Chỉ lưu ngày khác mặc định hoặc có ghi chú. Chỉ mục UNIQUE của meal_date hỗ trợ truy vấn khoảng. Một lần đọc theo tháng hoặc năm, cập nhật hàng loạt tối đa 31 ngày bằng batch. Không polling. Khi chỉnh cùng ngày trên hai thiết bị, lần ghi sau cùng có hiệu lực.
- API dùng /api, trả {data} hoặc {error:{code,message}}. Chỉ health và auth/login công khai. Webhook Telegram xác thực bằng secret riêng. Thao tác ghi từ giao diện cần Origin cùng nguồn và header X-Meal bằng 1. Giới hạn body 8 KiB, ghi chú 500 ký tự. Cookie ký, HttpOnly, SameSite Strict, Secure trên HTTPS, hạn 7 ngày. Đăng xuất xóa cookie trên thiết bị. D1 giới hạn 8 lần đăng nhập mỗi IP trong 10 phút, gồm cả lần thành công.
- Chưa thể đảm bảo mọi tải đều ở gói miễn phí. Theo dõi CPU khi đăng nhập PBKDF2, lượt gọi Worker và số dòng D1 đọc/ghi, đặc biệt khi có nhiều yêu cầu đăng nhập. Trước khi phát hành, đối chiếu [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/limits/) và [Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Không cần KV, R2, Queues hoặc máy chủ riêng.
