# Hustly TeamPilot

TeamPilot giúp đội thi phân tích đề, đối chiếu kỹ năng với rubric, phân công có giải thích, theo dõi tiến độ và chuẩn bị nộp bài. Nút “Thử demo HACK@HUSTLY” mở dữ liệu giả lập và hoạt động khi chưa cấu hình AI. Không gian làm việc lưu trong trình duyệt. Sau khi tải lại trang, bạn cần chọn lại tệp PDF nếu muốn phân tích lại tệp đó.

## Phát triển cục bộ

Dùng Node.js 22 từ 22.12 trở lên. Chạy `npm ci` rồi `npm run dev` và mở `http://localhost:3000`.

### Cấu hình AI

Xem [.env.example](.env.example) để cấu hình biến môi trường phía máy chủ. Có thể đặt biến trong môi trường chạy hoặc tệp `.env` cục bộ.

- `NINEROUTER_API_KEY` bật 9router. `NINEROUTER_BASE_URL` mặc định là `http://localhost:20128/v1`. `NINEROUTER_MODEL` ghi đè model mặc định trong tệp mẫu.
- `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2` và các khóa có hậu tố số tiếp theo bật Gemini. Có thể dùng thêm `GEMINI_API_KEY`. `GEMINI_MODEL` mặc định là `gemini-3.8-flash`.
- `DEEPSEEK_API_KEY` bật DeepSeek (`DEEPSEEK_BASE_URL` mặc định là `https://api.deepseek.com/v1`). `DEEPSEEK_MODEL` mặc định là `deepseek-chat` (văn bản) hoặc có thể đổi sang `deepseek-flash` / `deepseek-reasoner`.
- `OPEN_ROUTER_API_KEY` bật OpenRouter. `OPEN_ROUTER_MODEL` ghi đè model mặc định trong tệp mẫu.
- `GROQ_API_KEY` bật Groq cho yêu cầu văn bản. `GROQ_MODEL` mặc định là `openai/gpt-oss-120b`.
- `AI_TOTAL_BUDGET_MS` mặc định là `240000` mili giây cho toàn bộ các lần gọi AI trong một yêu cầu.
- `PORT` mặc định là `3000` khi chạy cục bộ. `DISABLE_HMR=true` tắt HMR và theo dõi thay đổi tệp trong chế độ phát triển. `npm start` đặt `NODE_ENV=production`.

`callChatJson` thử lần lượt 9router, Gemini, DeepSeek, OpenRouter và Groq theo các khóa đã cấu hình. Gemini luân phiên khóa được thử đầu tiên. Máy chủ đưa JSON Schema vào prompt và gửi kèm `response_format`. Nếu nhà cung cấp trả HTTP 400, máy chủ thử lại với `json_object`. Kết quả JSON sai cấu trúc được thử lại một lần trong cùng ngân sách thời gian.

## Kiểm tra và chạy bản production

```sh
npm run lint
npm test
npm run build
npm start
```

`npm run lint` kiểm tra kiểu TypeScript. `npm test` dùng phản hồi AI giả lập. `npm start` chạy Express với API và giao diện đã build trong `public/`. `npm run preview` chỉ xem bản build Vite. `npm run clean` dọn `public/` và `server.js` nếu có.

## Deploy on Vercel

Trong thư mục dự án, chạy `vercel login` và `vercel link`. Dùng `vercel env add` để thêm ít nhất một khóa `GEMINI_API_KEY_1`, `GEMINI_API_KEY`, `OPEN_ROUTER_API_KEY` hoặc `GROQ_API_KEY` nếu cần AI. Xem mục [Deploy on Vercel](DEPLOY.md#deploy-on-vercel) để cấu hình thêm khóa, model và môi trường Preview hoặc Production. Chạy `vercel deploy` để triển khai Preview và `vercel deploy --prod` để triển khai Production.

Vercel Hobby với Fluid compute giới hạn mỗi hàm ở 300 giây. TeamPilot giới hạn PDF ở 3 MB và đếm lượt gọi API riêng trên từng instance. 9router cục bộ không khả dụng trên Vercel. [Giới hạn Vercel Functions](https://vercel.com/docs/functions/limitations)

## Docker và Cloud Run

```sh
docker build -t teampilot .
docker run --rm -p 8080:8080 teampilot
```

Xem [hướng dẫn triển khai Cloud Run](DEPLOY.md) để thiết lập Secret Manager và kiểm tra bản triển khai.
