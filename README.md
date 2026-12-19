# Hustly TeamPilot

Bản chạy thật: https://teampilot-rho.vercel.app

Đội Next404, HACK@HUSTLY 2026, hướng Enhance cho Hustlyspace.

## Chuyện bắt đầu từ lúc ghép đội xong

Ai từng đi thi theo nhóm chắc nhớ cảm giác này. Lên Hustlyspace, Team Matching chạy một vòng, năm phút sau đã có đội bốn người, ai cũng có avatar đẹp và bio ghi "đam mê công nghệ". Cả nhóm tạo group chat, gửi sticker chào nhau, hẹn "tối nay đọc đề rồi chia việc nhé".

Rồi tối đó không ai đọc hết đề.

Đề thi dài mấy chục trang. Người thì đọc phần giải thưởng, người đọc phần thể lệ, còn bảng rubric thì mỗi người nhớ một con số. Chia việc theo kiểu "ông giỏi code thì code đi", thế là một người gánh hết backend, frontend lẫn deploy, còn mục video pitch chiếm cả đống điểm thì không ai nhận vì không ai biết dựng video. Đến ngày cuối mới phát hiện booklet ghi hạn nộp 23:59 nhưng cổng nộp trên dashboard khóa lúc 21:00. Ba tiếng đó là ba tiếng cả đội ngồi nhìn nhau.

Hustlyspace đã giải quyết rất tốt chuyện tìm người. Bọn mình làm TeamPilot cho đoạn tiếp theo: làm sao để đội vừa ghép xong đọc đúng đề, biết mình thiếu gì, chia việc có lý do và nộp bài trước khi cổng đóng. Tagline của bọn mình là "From forming teams to finishing competitions", nghe hơi to tát nhưng ý đúng là vậy.

## TeamPilot làm gì

Ứng dụng đi theo bảy bước, bước nào cũng sửa tay được nếu AI hiểu sai.

```mermaid
flowchart LR
  A[1. Nhập đề<br/>PDF hoặc dán chữ] --> B[2. Phân tích đề<br/>và rubric]
  B --> C[3. Hồ sơ đội<br/>kỹ năng, giờ rảnh]
  C --> D[4. Skill Gap]
  D --> E[5. Kế hoạch<br/>và phân công]
  E --> F[6. Kanban]
  F --> G[7. Checklist<br/>nộp bài]
  D -. thiếu người .-> H[Quay lại<br/>Team Matching]
  classDef g fill:#f1f5f9,stroke:#475569,color:#0f172a;
  class A,B,C,D,E,F,G,H g;
```

Đầu tiên, đội thả file đề PDF hoặc dán nội dung vào. AI bóc ra mục tiêu, những thứ phải nộp, rubric kèm trọng số, các mốc hạn và kỹ năng cần có. Mỗi tiêu chí đi kèm câu trích nguyên văn từ đề, để khi AI bịa thì cả đội thấy ngay là nó bịa. Nếu đề tự mâu thuẫn, như vụ 23:59 với 21:00 ở trên, app gắn nhãn "Cần xác nhận" và không cho đội lờ đi.

Sau đó mỗi thành viên khai kỹ năng theo thang 1 đến 5 và số giờ rảnh mỗi ngày. Ai lười gõ thì bấm "Điền từ CV", dán CV hoặc tải CV PDF lên, AI tự rút kỹ năng ra kèm bằng chứng lấy từ CV.

Bước Skill Gap là phần bọn mình thích nhất. Ma trận ở đây nối từng kỹ năng với số điểm rubric đang bị đe dọa và chấm ba mức Đủ, Mỏng, Thiếu. "Mỏng" là khi chỉ một người biết làm, người đó ốm một hôm là xong. Khi thiếu hẳn một kỹ năng, app gợi ý ai trong đội có thể gánh tạm và phải bù bao nhiêu giờ, hoặc chỉ đường quay về Team Matching để tìm đúng mảnh còn thiếu.

Kế hoạch ở bước 5 xếp việc theo trọng số rubric. Việc nào cũng có ô "Vì sao chọn người này", tính từ độ khớp kỹ năng, giờ rảnh và lượng việc người đó đang ôm. Trưởng nhóm vẫn được đổi người, nhưng nếu đẩy sáu tiếng backend cho bạn chỉ có tám tiếng rảnh và kỹ năng 1/5 thì thẻ của bạn ấy đỏ lên ngay, báo quá tải theo phần trăm. Tranh cãi chuyện chia việc vì thế có số liệu để cãi.

Kanban ở bước 6 tính tiến độ theo giờ công chứ không theo số thẻ, nên xong mười việc lặt vặt không làm thanh tiến độ đẹp giả. Bước 7, Submission Guardian, đặt hạn nội bộ sớm hơn ba tiếng so với mốc khóa cổng sớm nhất, bắt đội tick từng mục phải nộp và xuất toàn bộ kế hoạch ra file Markdown.

## Vì sao làm theo cách này

Bọn mình có vài lựa chọn mà nhìn qua thì tưởng lười, nhưng có lý do hẳn hoi.

App không có đăng nhập và không có database. Không gian làm việc lưu ngay trong trình duyệt. Đội thi cần mở link là dùng được trong lúc đang chạy deadline, không ai muốn tạo thêm tài khoản thứ mười bảy trong đời. Cái giá phải trả là tải lại trang thì phải chọn lại file PDF nếu muốn phân tích lại file đó.

Nút "Thử demo HACK@HUSTLY" mở một đội giả lập, có nhãn "Dữ liệu giả lập" rõ ràng, với rubric 25/20/20/15/10/10 và đúng vụ hạn nộp mâu thuẫn. Demo chạy được cả khi chưa cấu hình AI, vì bọn mình biết wifi và quota API có thói quen chết đúng lúc giám khảo đang xem.

AI được gọi từ phía máy chủ chứ không từ trình duyệt, để khóa API không lộ ra ngoài. Máy chủ có một chuỗi dự phòng gồm nhiều nhà cung cấp: hết lượt ở chỗ này thì sang chỗ khác. Mỗi lần gọi đều có AI Trace cho biết model nào trả lời, mã HTTP và mất bao lâu, ai nghi AI chạy giả thì cứ mở ra xem.

Còn những thứ bọn mình cố ý không làm: AI chấm điểm bài, dự đoán đội nào bỏ cuộc, tích hợp thật với Hustly, Discord hay GitHub. Mấy cái đó hay, nhưng trong thời gian một cuộc thi thì làm ẩu còn tệ hơn không làm.

## Chạy thử trên máy

Cần Node.js 22, từ bản 22.12 trở lên.

```sh
npm ci
npm run dev
```

Mở `http://localhost:3000`. Không có khóa AI nào thì bấm nút demo là vẫn xem được cả luồng.

### Cấu hình AI

Biến môi trường phía máy chủ nằm trong [.env.example](.env.example). Đặt trong môi trường chạy hoặc trong file `.env` cục bộ đều được.

- `NINEROUTER_API_KEY` bật 9router. `NINEROUTER_BASE_URL` mặc định là `http://localhost:20128/v1`. `NINEROUTER_MODEL` ghi đè model mặc định trong file mẫu.
- `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2` và các khóa có hậu tố số tiếp theo bật Gemini. Có thể dùng thêm `GEMINI_API_KEY`. `GEMINI_MODEL` mặc định là `gemini-3.8-flash`.
- `DEEPSEEK_API_KEY` bật DeepSeek (`DEEPSEEK_BASE_URL` mặc định là `https://api.deepseek.com/v1`). `DEEPSEEK_MODEL` mặc định là `deepseek-chat` (văn bản), có thể đổi sang `deepseek-flash` hoặc `deepseek-reasoner`.
- `OPEN_ROUTER_API_KEY` bật OpenRouter. `OPEN_ROUTER_MODEL` ghi đè model mặc định trong file mẫu.
- `GROQ_API_KEY` bật Groq cho yêu cầu văn bản. `GROQ_MODEL` mặc định là `openai/gpt-oss-120b`.
- `AI_TOTAL_BUDGET_MS` mặc định là `240000` mili giây cho toàn bộ các lần gọi AI trong một yêu cầu.
- `PORT` mặc định là `3000` khi chạy cục bộ. `DISABLE_HMR=true` tắt HMR và việc theo dõi thay đổi file trong chế độ phát triển. `npm start` đặt `NODE_ENV=production`.

`callChatJson` thử lần lượt 9router, Gemini, DeepSeek, OpenRouter rồi Groq, tùy khóa nào đã cấu hình. Gemini được thử trước và luân phiên giữa các khóa. Máy chủ đưa JSON Schema vào prompt và gửi kèm `response_format`. Nếu nhà cung cấp trả HTTP 400, máy chủ thử lại với `json_object`. Kết quả JSON sai cấu trúc được thử lại một lần trong cùng ngân sách thời gian.

## Kiểm tra và chạy bản production

```sh
npm run lint
npm test
npm run build
npm start
```

`npm run lint` kiểm tra kiểu TypeScript. `npm test` dùng phản hồi AI giả lập nên không tốn quota. `npm start` chạy Express với API và giao diện đã build trong `public/`. `npm run preview` chỉ xem bản build Vite. `npm run clean` dọn `public/` và `server.js` nếu có.

## Deploy lên Vercel

Trong thư mục dự án, chạy `vercel login` và `vercel link`. Dùng `vercel env add` để thêm ít nhất một khóa `GEMINI_API_KEY_1`, `GEMINI_API_KEY`, `OPEN_ROUTER_API_KEY` hoặc `GROQ_API_KEY` nếu cần AI. Mục [Deploy on Vercel](DEPLOY.md#deploy-on-vercel) hướng dẫn thêm khóa, model và môi trường Preview hoặc Production. Chạy `vercel deploy` để lên Preview và `vercel deploy --prod` để lên Production.

Vercel Hobby với Fluid compute giới hạn mỗi hàm ở 300 giây. TeamPilot giới hạn PDF ở 3 MB và đếm lượt gọi API riêng trên từng instance. 9router chạy cục bộ nên không dùng được trên Vercel. Chi tiết ở [Giới hạn Vercel Functions](https://vercel.com/docs/functions/limitations).

## Docker và Cloud Run

```sh
docker build -t teampilot .
docker run --rm -p 8080:8080 teampilot
```

[Hướng dẫn triển khai Cloud Run](DEPLOY.md) có phần thiết lập Secret Manager và kiểm tra bản triển khai.

## Tài liệu khác của đội

- [Spec và prompt](docs/TeamPilot_Spec_va_Prompt_AI_Studio.md)
- [Kịch bản video, pitch và Q&A](docs/Script_Pitch_Video_QA.md)
- [Ma trận kiểm thử và bug log](docs/Test_Matrix_va_Bug_Log.md)
