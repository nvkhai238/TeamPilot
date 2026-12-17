# Hustly TeamPilot

TeamPilot giúp đội thi phân tích đề, đối chiếu kỹ năng với rubric, phân công có giải thích, theo dõi tiến độ và chuẩn bị nộp bài. Nút “Thử demo HACK@HUSTLY” mở dữ liệu giả lập và hoạt động khi chưa cấu hình AI. Không gian làm việc lưu trong trình duyệt. Sau khi tải lại trang, bạn cần chọn lại tệp PDF nếu muốn phân tích lại tệp đó.

## Phát triển cục bộ

Dùng Node.js 22 từ 22.12 trở lên. Chạy `npm ci` rồi `npm run dev` và mở `http://localhost:3000`.

### Cấu hình AI

Xem [.env.example](.env.example) để cấu hình biến môi trường phía máy chủ. Có thể đặt biến trong môi trường chạy hoặc tệp `.env` cục bộ.

- `NINEROUTER_API_KEY` bật 9router. `NINEROUTER_BASE_URL` mặc định là `http://localhost:20128/v1`. `NINEROUTER_MODEL` ghi đè model mặc định trong tệp mẫu.
- `OPEN_ROUTER_API_KEY` bật OpenRouter. `OPEN_ROUTER_MODEL` ghi đè model mặc định trong tệp mẫu.
- `PORT` mặc định là `3000` khi chạy cục bộ. `DISABLE_HMR=true` tắt HMR và theo dõi thay đổi tệp trong chế độ phát triển. `npm start` đặt `NODE_ENV=production`.

`callChatJson` thử 9router trước và chuyển sang OpenRouter khi cần nếu cả hai đã được cấu hình. Máy chủ đưa JSON Schema vào prompt và gửi kèm `response_format`. Nếu nhà cung cấp trả HTTP 400, máy chủ thử lại với `json_object`. Kết quả JSON sai cấu trúc được thử lại một lần trước khi báo lỗi.

## Kiểm tra và chạy bản production

```sh
npm run lint
npm test
npm run build
npm start
```

`npm run lint` kiểm tra kiểu TypeScript. `npm test` dùng phản hồi AI giả lập. `npm start` chạy Express với API và giao diện đã build trong `dist/`. `npm run preview` chỉ xem bản build Vite. `npm run clean` dọn `dist/` và `server.js` nếu có.

## Docker và Cloud Run

```sh
docker build -t teampilot .
docker run --rm -p 8080:8080 teampilot
```

Xem [hướng dẫn triển khai Cloud Run](DEPLOY.md) để thiết lập Secret Manager và kiểm tra bản triển khai.
