# Hustly TeamPilot — Test Matrix, Bug Log & Checklist Kiểm tra Quyền Link (QA/QC)

- **Đội thi:** Next404 — Cuộc thi **HACK@HUSTLY 2026** (Hướng *Enhance — Hustlyspace*)
- **Sản phẩm:** Hustly TeamPilot (*"From forming teams to finishing competitions"*)
- **Phụ trách QA/QC:** Kiểm thử luồng E2E, Automated Tests, Bug Log, Bảo mật & Sẵn sàng nộp bài
- **Ngày chốt kiểm định:** 19/12/2026

---

## 1. Tổng hợp Chỉ số Chất lượng (QA Executive Summary)

| Hạng mục kiểm định | Công cụ / Phương thức | Kết quả đạt được | Trạng thái |
|---|---|---|---|
| **Kiểm tra kiểu tĩnh (`npm run lint`)** | TypeScript `tsc --noEmit` (`"strict": true`) | `0` lỗi kiểu dữ liệu trên toàn bộ client & server | **PASS** |
| **Kiểm thử tự động (`npm test`)** | Node.js Test Runner (`8` tệp `*.test.ts`) | **`93 / 93` test cases PASS** (`~400 ms`) | **PASS** |
| **Đóng gói Production (`npm run build`)** | Vite Production Build (`public/`) | Build sạch (`~395 kB` JS, `~57 kB` CSS), `0` cảnh báo | **PASS** |
| **Quét rò rỉ khóa bí mật (`public/`)** | Static Bundle Scan (`grep`) | `0` API key / `0` URL upstream AI lọt ra trình duyệt | **PASS** |
| **Kiểm thử E2E Trình duyệt + CSP** | Playwright Chromium (`NODE_ENV=production`) | Đi trọn 7 bước P0 + P1 BTC + Mobile, `0` lỗi JS / `0` lỗi CSP | **PASS** |
| **Kiểm thử Live AI End-to-End** | DeepSeek Official API (`deepseek-chat`) | `200 OK` trên cả 4 route AI + `/api/health`, JSON khớp schema | **PASS** |

### Danh sách 8 Tệp Kiểm thử Tự động trong Codebase
1. `src/server/http.test.ts` — Kiểm thử tích hợp HTTP Express: `/api/health`, Rate Limit `20 req/60s/IP`, chống giả mạo `X-Forwarded-For`, giới hạn `3 MB` PDF & `4 MiB` JSON, mã lỗi `400/413/415/429/502/503`, phục vụ SPA Production kèm `Content-Security-Policy` và redirect `/` trên Vercel.
2. `src/server/geminiService.test.ts` — Kiểm thử chuỗi điều phối 5 nhà cung cấp (`9router -> Gemini -> DeepSeek -> OpenRouter -> Groq`), luân phiên khóa Gemini, fallback `json_object` khi gặp HTTP 400, retry JSON sai schema trong ngân sách `AI_TOTAL_BUDGET_MS`, chống rò rỉ khóa vào `AiTrace`.
3. `src/utils/teampilotLogic.test.ts` — Kiểm thử tính toán ma trận Skill Gap, điểm Rubric rủi ro, tải công việc thành viên, cảnh báo quá tải & thiếu kỹ năng (cả người làm chính lẫn dự phòng), phát hiện phụ thuộc vòng, tính hạn nội bộ `-3 giờ` theo múi giờ Việt Nam.
4. `src/utils/teampilotValidation.test.ts` — Kiểm thử biên toàn bộ các hàm type-guard dùng chung giữa client và server (`isAiTrace`, `isTeamMember`, `isExtractedSkillProfile`, `isSkillGapEntry`, `isExecutionTask`, `isSubmissionItem`, `isUniqueRows`).
5. `src/utils/aiRequest.test.ts` — Kiểm thử lớp gọi API phía client (`fetchAiResult`): xác thực payload của cả 4 hành động AI, lọc bỏ `AiTrace` lỗi mà không làm mất kết quả, chặn HTTP 200 sai cấu trúc, xử lý lỗi `502` HTML gateway và `AbortController`.
6. `src/utils/workspaceState.test.ts` — Kiểm thử lưu trữ và khôi phục `localStorage`, tự động phục hồi an toàn khi dữ liệu hỏng, đồng bộ Checklist & Hạn nội bộ khi sửa đề hoặc xóa thành viên.
7. `src/utils/workspaceMarkdown.test.ts` — Kiểm thử xuất tệp `teampilot-ke-hoach-va-checklist.md` và escape toàn bộ thẻ HTML/`<script>` nguy hiểm.
8. `src/utils/briefUpload.test.ts` — Kiểm thử kiểm tra chữ ký tệp PDF (`%PDF-` và `%%EOF`), giới hạn `3 MB` và thông báo lỗi tiếng Việt theo đúng thứ tự ưu tiên.

---

## 2. Ma trận Kiểm thử Chi tiết (Test Matrix)

### Nhóm A — Luồng Nghiệp vụ Chính (7 Bước P0 + Tổng quan BTC P1)

| Mã TC | Màn hình / Tính năng | Kịch bản kiểm thử | Kết quả mong đợi | Thực tế |
|---|---|---|---|---|
| **TC-A01** | Bước 1: Nhập đề bài | Mở trang lần đầu khi chưa có dữ liệu | Mở ở Bước 1; các Bước 2–7 trên Sidebar bị khóa kèm icon `Lock`; nút `Phân tích đề bằng AI` bị vô hiệu hóa | **PASS** |
| **TC-A02** | Bước 1: Kéo-thả & Chọn PDF | Kéo tệp `.pdf` hợp lệ (`<= 3 MB`) hoặc tệp giả danh `.txt` đổi đuôi `.pdf` vào vùng upload | Khung thả sáng màu xanh dương khi kéo qua; chấp nhận PDF hợp lệ (chuyển viền xanh lá), chặn tệp giả/rỗng/`> 3 MB` kèm cảnh báo đỏ | **PASS** |
| **TC-A03** | Bước 1: Văn bản đề & Đếm ký tự | Bấm `Điền đề mẫu HACK@HUSTLY` và thử vượt ngưỡng `120.000` ký tự | Điền đúng `1.906 / 120.000 ký tự`; khi `> 120.000` ký tự hiện cảnh báo đỏ và khóa nút phân tích | **PASS** |
| **TC-A04** | Bước 1: Khởi tạo Demo & `?autostart=1` | Bấm `Thử demo HACK@HUSTLY` hoặc mở URL `/?autostart=1` ở phiên mới | Vào thẳng Bước 2 với nhãn `Dữ liệu giả lập` không cần cấu hình API key | **PASS** |
| **TC-A05** | Bước 2: Phân tích đề (Xem gọn & Sửa) | Kiểm tra dải 4 KPI, thẻ Rubric tỷ trọng, trích dẫn nguồn và chuyển sang `Chỉnh sửa thông tin` | Hiển thị `100%` Rubric (`25/20/20/15/10/10`), `4 mục`, `6 kỹ năng`, `1 cần xác nhận`; bấm sửa/thêm/xóa cập nhật tức thì; cảnh báo khi tổng Rubric `!= 100%` | **PASS** |
| **TC-A06** | Bước 2: Cảnh báo mâu thuẫn tài liệu | Kiểm tra xung đột hạn nộp Booklet (`23:59`) vs Dashboard (`21:00`) | Hiển thị khối cảnh báo vàng kèm badge `Cần xác nhận` và nút `Xác nhận hướng xử lý` đồng bộ xuyên suốt tới Bước 7 | **PASS** |
| **TC-A07** | Bước 3: Hồ sơ đội & Quỹ giờ | Sửa giờ rảnh/ngày (`0–24`), thêm kỹ năng mới (`Docker`), thêm/xóa thành viên | Tính đúng tổng giờ/ngày & giờ sprint (`23h/ngày · 46h trong 2 ngày`); chặn xóa khi chỉ còn 1 thành viên; bật banner `planNeedsReview` nếu đã có kế hoạch | **PASS** |
| **TC-A08** | Bước 3: Trích xuất kỹ năng từ CV | Mở `Điền từ CV`, dán mô tả kinh nghiệm và chạy Live AI (`extract-skills`) | Trích xuất đúng danh sách kỹ năng (tối đa 12) kèm mức `1–5` và đoạn trích bằng chứng nguyên văn; chỉ nâng mức nếu cao hơn mức hiện có | **PASS** |
| **TC-A09** | Bước 4: Ma trận Skill Gap | Kiểm tra bảng Kỹ năng x Thành viên, điểm Rubric rủi ro và lỗ hổng cố ý | Phát hiện `Video Editing & Pitching` ở mức `Thiếu · 2/4 · 35 điểm` và `Full-stack & Gemini AI` ở mức `Mỏng` (do chỉ có 1 người đạt 4/5, thiếu dự phòng); tổng rủi ro không cộng trùng tiêu chí | **PASS** |
| **TC-A10** | Bước 4: Inspector & Vòng lặp Hustly | Bấm vào từng ô điểm thành viên và mở mục `Tìm đồng đội qua Hustly Team Matching` | Cột giải thích cập nhật đúng mức thiếu hụt của thành viên đó, gợi ý người gánh tạm + số giờ bù thêm, và hiển thị bộ lọc minh họa quay về Hustly (không bịa link khóa học ngoài) | **PASS** |
| **TC-A11** | Bước 5: Kế hoạch & Giải thích phân công | Kiểm tra danh sách công việc do Demo / Live AI sinh ra | Sắp xếp giảm dần theo trọng số Rubric; mỗi việc có đủ `"Vì sao chọn người này"` (viền nhấn xanh dương), người dự phòng, tiêu chí nghiệm thu và phụ thuộc | **PASS** |
| **TC-A12** | Bước 5: Đổi người & Cảnh báo tức thì | Chuyển việc 6h yêu cầu `Full-stack 4/5` sang `Thanh Hà` (`4h/ngày = 8h`, kỹ năng `1/5`) | Thẻ tải của Thanh Hà chuyển đỏ `10.5h / 8h · Quá tải (131%)`; hiện cảnh báo kép: **Quá tải giờ làm** và **Chưa đủ kỹ năng** | **PASS** |
| **TC-A13** | Bước 5: Sửa việc & Chặn phụ thuộc vòng | Mở `Sửa công việc` trên `task-1` và tích phụ thuộc ngược vào `task-2` (vốn phụ thuộc `task-1`) | Chặn lưu và báo lỗi đỏ: *"Các công việc đang phụ thuộc vòng hoặc thiếu việc tiên quyết"* | **PASS** |
| **TC-A14** | Bước 6: Kanban & Tiến độ trọng số | Kéo-thả hoặc bấm nút chuyển việc 6h sang `Hoàn thành (Done)` và lọc theo thành viên | Cột đích sáng viền nét đứt xanh dương khi kéo qua; tiến độ tăng chính xác từ `20%` (`6/30h`) lên `40%` (`12/30h`); bộ lọc hiển thị đúng đầu việc | **PASS** |
| **TC-A15** | Bước 6: Lưu trữ `localStorage` qua F5 | Tải lại trang trình duyệt (`F5`) sau khi đổi tiến độ Kanban | Khôi phục đúng Bước 6, giữ nguyên `40%` tiến độ và các thay đổi phân công | **PASS** |
| **TC-A16** | Bước 7: Submission Guardian | Xác nhận mâu thuẫn hạn nộp + xác nhận đủ 6 mục bắt buộc (để trống 1 mục tùy chọn) | Thanh **Readiness Meter** tăng lên `6/7 mục` và chuyển sang trạng thái xanh *"Đã xác nhận các mục bắt buộc"*; không tự nhận đã kiểm tra link ngoài | **PASS** |
| **TC-A17** | Bước 7: Hạn nội bộ & Xuất Markdown | Kiểm tra đề xuất hạn nội bộ và bấm `Tải kế hoạch và checklist (.md)` | Đề xuất đúng `19/12/2026 18:00` (sớm hơn mốc `21:00` đúng 3 tiếng); tải thành công tệp `teampilot-ke-hoach-va-checklist.md` | **PASS** |
| **TC-A18** | P1: Tổng quan BTC & Đặt lại Demo | Mở `Tổng quan BTC (Mẫu)` và bấm `Đặt lại demo` | Hiển thị bảng 4 đội với nhãn `Dữ liệu giả lập` rõ ràng (`54%` TB, `3` đội cần hỗ trợ), không có nút loại đội tự động; bấm đặt lại xóa sạch về Bước 1 | **PASS** |

---

### Nhóm B — Hợp đồng Backend API, Chuỗi AI Providers & Xử lý Lỗi

| Mã TC | Endpoint / Cơ chế | Kịch bản kiểm thử | Kết quả mong đợi | Thực tế |
|---|---|---|---|---|
| **TC-B01** | `GET /api/health` | Gọi khi chưa có key và khi đã cấu hình nhiều providers | Trả `200 { ok: true, aiConfigured, providers }` với `Cache-Control: no-store`, không lộ giá trị khóa | **PASS** |
| **TC-B02** | Honest AI Fallback | Gọi `/api/ai/analyze-brief` khi máy chủ chưa cấu hình khóa AI | Trả `503 AI_NOT_CONFIGURED` kèm `AiTrace`; UI báo lỗi trung thực và gợi ý dùng Demo, tuyệt đối không trả dữ liệu mẫu giả làm AI | **PASS** |
| **TC-B03** | Chuỗi Fallback & Xoay khóa | Provider đầu trả `429`/`503`/timeout khi có provider dự phòng | Tự động chuyển theo thứ tự `9router -> Gemini (xoay vòng khóa) -> DeepSeek -> OpenRouter -> Groq`; ghi đầy đủ từng bước vào `AiTrace` | **PASS** |
| **TC-B04** | Tương thích JSON Schema | Provider trả `HTTP 400` với `json_schema` hoặc trả JSON bọc trong Markdown fence | Tự thử lại `json_object`, bóc tách Markdown fence, kiểm tra schema nghiêm ngặt và thử lại tối đa 1 lần trong ngân sách `AI_TOTAL_BUDGET_MS` | **PASS** |
| **TC-B05** | Ràng buộc đầu vào `/api/ai/*` | Gửi JSON sai cú pháp, charset khác UTF-8, cả đội `0 giờ rảnh`, hoặc trùng ID thành viên | Trả đúng `400 INVALID_JSON`, `415 UNSUPPORTED_ENCODING`, `400 NO_TEAM_CAPACITY`, `400 INVALID_PAYLOAD` trước khi gọi AI | **PASS** |
| **TC-B06** | Route `/api/*` không tồn tại | Gọi `GET /api/missing` | Trả `404 JSON { code: 'API_NOT_FOUND' }`, không trả nhầm trang HTML của SPA | **PASS** |

---

### Nhóm C — Bảo mật, Giới hạn Tải & Chống Ảo giác (Security & Safety)

| Mã TC | Hạng mục bảo mật | Kịch bản kiểm thử | Kết quả mong đợi | Thực tế |
|---|---|---|---|---|
| **TC-C01** | Bảo vệ khóa bí mật | Quét toàn bộ thư mục build `public/` và kiểm tra phản hồi `AiTrace` | Không tồn tại biến môi trường hay chuỗi khóa trong bundle client hoặc log `AiTrace` | **PASS** |
| **TC-C02** | CSP & Security Headers | Kiểm tra header phản hồi ở `NODE_ENV=production` và Console trình duyệt | Có đủ `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, ẩn `X-Powered-By`; `0` lỗi vi phạm CSP | **PASS** |
| **TC-C03** | Rate Limiting & Chống Spoof IP | Gửi liên tiếp `21` yêu cầu `/api/ai/*` trong 60 giây với `X-Forwarded-For` giả mạo khi chạy local | Yêu cầu thứ 21 bị chặn `429 RATE_LIMITED` kèm header `Retry-After: 60` (chỉ tin `X-Forwarded-For` khi có `VERCEL` hoặc `K_SERVICE`) | **PASS** |
| **TC-C04** | Chống Prompt Injection & Ảo giác trích dẫn | Đề bài/CV chứa lệnh ẩn hoặc model tự bịa câu trích dẫn không có trong văn bản dán | Dữ liệu được đóng khung `<untrusted_...>`; câu trích dẫn không khớp văn bản gốc bị loại bỏ tự động (`groundBriefEvidence`) | **PASS** |
| **TC-C05** | Chống XSS khi hiển thị & xuất file | Nhập chuỗi `# <script>alert(1)</script>` vào ghi chú bằng chứng rồi xuất `.md` | React render an toàn dạng văn bản thuần; tệp Markdown escape toàn bộ ký tự đặc biệt `\<script\>` | **PASS** |

---

### Nhóm D — Giao diện, Đáp ứng Thiết bị & Trải nghiệm Hành vi (UI/UX)

| Mã TC | Hạng mục UI/UX | Kịch bản kiểm thử | Kết quả mong đợi | Thực tế |
|---|---|---|---|---|
| **TC-D01** | Phân cấp hành động & Sidebar | Quan sát trạng thái điều hướng qua 7 bước trên màn hình Laptop (`1280x800`) | Bước hoàn thành có dấu tích xanh `✓`, bước đang mở có thanh nhấn xanh dương, bước chưa đủ dữ liệu có icon `Lock`; có `StepFooterNav` ở cuối các trang dài | **PASS** |
| **TC-D02** | Responsive Mobile (`375x812`) | Thu nhỏ màn hình về kích thước điện thoại, mở menu và thao tác ma trận/bảng | Nút hamburger mở `<dialog>` mượt mà; bảng Skill Gap và Tổng quan BTC cuộn ngang an toàn không vỡ khung | **PASS** |
| **TC-D03** | Chuyển đổi Giao diện Sáng / Tối | Bấm nút `Chế độ tối` trên thanh công cụ và tải lại trang | Đổi tức thì giữa Dark/Light mode, độ tương phản chữ đạt chuẩn dễ đọc và lưu lựa chọn vào `localStorage` | **PASS** |

---

## 3. Nhật ký Lỗi & Cải tiến Đã Xử lý (Bug & UX Improvement Log)

| Mã ghi nhận | Mức độ | Tệp liên quan | Mô tả lỗi / Điểm yếu phát hiện khi test | Cách khắc phục & Commit xác nhận | Trạng thái |
|---|---|---|---|---|---|
| **BUG-01** | **Medium** | `src/components/StepCompetitionAnalysis.tsx` | Hàm thêm tiêu chí Rubric và Kỹ năng sinh ID bằng `Date.now()`; nếu tạo nhanh trong cùng 1 ms sẽ gây trùng ID, làm `isUniqueRows` từ chối khôi phục `localStorage` sau khi reload và gây lỗi `400` khi gọi API. | Chuyển sang `crypto.randomUUID()` đồng bộ với Deliverables và Deadlines (`a83e013`). | **ĐÃ SỬA & VERIFIED** |
| **BUG-02** | **Medium** | `src/components/TaskEditor.tsx` | Form sửa công việc kiểm tra `effortHours > 0` nhưng thiếu kiểm tra số nguyên `1..5` cho `requiredSkillLevel` trong JS, tiềm ẩn nguy cơ làm hỏng dữ liệu lưu trong `localStorage`. | Bổ sung kiểm tra `Number.isInteger` trong khoảng `1..5` kèm thông báo lỗi tiếng Việt và `step="1"` (`a83e013`). | **ĐÃ SỬA & VERIFIED** |
| **BUG-03** | **Low** | `src/data/demoHackHustly.ts` | Mô tả `DEMO_TASKS[0]` hiển thị giới hạn PDF `10MB`, bất nhất với giới hạn thực tế `3 MB` trên giao diện Bước 1, Bước 3, Backend và tài liệu triển khai. | Đồng bộ nội dung và tiêu chí nghiệm thu của `DEMO_TASKS[0]` về đúng `3 MB` (`a83e013`). | **ĐÃ SỬA & VERIFIED** |
| **IMP-04** | **Low** | `tsconfig.json` | Chưa bật `"strict": true` trong cấu hình kiểm tra kiểu của TypeScript. | Bật `"strict": true` và xác minh `0` lỗi trên toàn bộ dự án (`a83e013`). | **ĐÃ SỬA & VERIFIED** |
| **UX-01..05** | **Medium** | `StepSubmissionGuardian`, `StepImportBrief`, `StepCompetitionAnalysis`, `ProgressBar`, `StepFooterNav` | Ô `Hạn nội bộ` bị cắt chữ ở Bước 7; Bước 1 hụt khung bên phải; `<progress>` mặc định lệch màu xanh lá; Bước 2 dày đặc ô form khó đọc lướt; thiếu nút chuyển bước cuối trang dài. | Mở rộng ô hạn nội bộ, chia lưới 2 cột Bước 1, tạo `ProgressBar` xanh dương, thêm chế độ Xem gọn/Chỉnh sửa Bước 2 và `StepFooterNav` (`a83e013`). | **ĐÃ SỬA & VERIFIED** |
| **FEAT-DS** | **Info** | `src/server/geminiService.ts` | Bổ sung nhà cung cấp chính thức `DeepSeek` (`deepseek-chat` / `deepseek-flash`) theo khóa thực tế của đội để kiểm thử Live AI. | Tích hợp `DEEPSEEK_API_KEY`, xử lý `json_object` trực tiếp và thêm unit tests nâng tổng số lên `93/93` (`b5ffebd`). | **ĐÃ SỬA & VERIFIED** |
| **UX-BEH** | **Medium** | `index.css`, `SidebarNav`, Bước 1–7 | Các thẻ phẳng đồng màu, thiếu phản hồi kéo-thả PDF/Kanban và tín hiệu hoàn thành từng bước trên thanh điều hướng. | Tăng phân cấp `.surface-card` & CTA, thêm dấu tích `✓`/khóa `Lock` Sidebar, drag-drop PDF & Kanban highlight, 4 KPI Bước 2 và Readiness Meter Bước 7 (`3201f27`). | **ĐÃ SỬA & VERIFIED** |

---

## 4. Checklist Kiểm tra Quyền Link & Đóng gói Nộp bài (Dành cho QA Trước 18:00 Ngày 19/12)

> **Quy tắc vàng:** Mọi đường dẫn nộp cho Ban Giám Khảo **BẮT BUỘC** phải mở thử trên **cửa sổ Ẩn danh (Incognito / Private Window)** bằng mạng ngoài (hoặc điện thoại 4G) trước khi bấm gửi form Hustlyspace.

- [ ] **1. Kiểm tra Link Public Prototype (Vercel / Cloud Run):**
  - [ ] Mở `<PUBLIC_URL>` trong tab Ẩn danh -> trang tải nhanh, giao diện hiển thị đúng bản commit mới nhất (`3201f27+`), không bị chặn màn hình đăng nhập Vercel SSO / Deployment Protection.
  - [ ] Mở `<PUBLIC_URL>/api/health` -> trả về `{"ok":true,"aiConfigured":true,...}` (xác nhận biến môi trường AI trên server thật đã hoạt động).
  - [ ] Bấm thử **cả 2 luồng** trên tab Ẩn danh: (1) Dán 1 đoạn đề ngắn bấm `Phân tích đề bằng AI` ra kết quả thật, và (2) Bấm `Thử demo HACK@HUSTLY` đi mượt từ Bước 1 tới Bước 7 + tải tệp `.md`.
  - [ ] Xác nhận quota API và dịch vụ hosting được giữ hoạt động liên tục tối thiểu **đến hết 23:59 ngày 20/12/2026**.
- [ ] **2. Kiểm tra Thư mục Google Drive `Next404_HACK@HUSTLY_2026`:**
  - [ ] Tên thư mục đúng chuẩn quy định, bên trong **chỉ chứa đúng 2 tệp**: `FounderMemo.pdf` và `Video.mp4` (không để sót bản nháp hay thư mục con thừa).
  - [ ] Quyền chia sẻ của **cả thư mục lẫn từng tệp bên trong**: *"Bất kỳ ai có đường liên kết đều có thể xem" (Anyone with the link -> Viewer)*.
  - [ ] Mở link Drive trong tab Ẩn danh:
    - [ ] `FounderMemo.pdf` xem trực tiếp được, gói gọn đúng **tối đa 1 trang A4** (không bị rớt dòng sang trang 2), ảnh chụp màn hình đã che thông tin cá nhân thật, link Prototype gắn trong PDF bấm vào mở được ngay.
    - [ ] `Video.mp4` phát trực tiếp có tiếng rõ ràng, độ phân giải nét, tổng thời lượng **`<= 3:00`** (khuyến nghị `2:40 – 2:50`).
- [ ] **3. Xác nhận Giờ Nộp An Toàn (Tránh xung đột 21:00 vs 23:59):**
  - [ ] Khóa toàn bộ tệp ở hạn nội bộ **18:00 ngày 19/12/2026**.
  - [ ] Hoàn tất gửi biểu mẫu trên Dashboard Hustlyspace **trước 20:30 ngày 19/12/2026** (trước mốc khóa cổng sớm `21:00`) và chụp màn hình biên nhận nộp bài lưu cho cả nhóm.
