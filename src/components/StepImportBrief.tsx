import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, FileText, Loader2, Play, Upload } from 'lucide-react';
import { DEMO_BRIEF_TEXT } from '../data/demoHackHustly.ts';

interface StepImportBriefProps {
  rawBriefText: string;
  uploadedFileName: string | null;
  onChangeBriefText: (text: string) => void;
  onChangeUploadedFile: (fileName: string | null, base64: string | null) => void;
  pdfBase64: string | null;
  isAnalyzing: boolean;
  errorMessage: string | null;
  onAnalyzeWithAi: () => void;
  onLoadDemo: () => void;
  onFallbackToDemo: () => void;
}

const MAX_PDF_BYTES = 10 * 1024 * 1024;

export function StepImportBrief({
  rawBriefText,
  uploadedFileName,
  onChangeBriefText,
  onChangeUploadedFile,
  pdfBase64,
  isAnalyzing,
  errorMessage,
  onAnalyzeWithAi,
  onLoadDemo,
  onFallbackToDemo,
}: StepImportBriefProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdfType =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdfType) {
      setFileError('Chỉ hỗ trợ tệp định dạng PDF (.pdf).');
      e.target.value = '';
      return;
    }

    if (file.size === 0) {
      setFileError('Tệp PDF đang rỗng. Vui lòng chọn tệp hợp lệ.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setFileError('Tệp vượt quá giới hạn 10 MB. Vui lòng nén nhỏ hơn hoặc dán văn bản.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      onChangeUploadedFile(file.name, base64);
    };
    reader.onerror = () => {
      setFileError('Không đọc được tệp trên trình duyệt. Vui lòng thử lại.');
    };
    reader.readAsDataURL(file);
  };

  const canAnalyze = Boolean(rawBriefText.trim() || pdfBase64) && !isAnalyzing;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Nhập đề cuộc thi để bắt đầu điều phối đội
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Sau khi đã lập đội trên Hustlyspace, hãy tải lên Booklet PDF hoặc dán yêu cầu cuộc thi.
              TeamPilot trích xuất rubric, phát hiện xung đột hạn nộp, đối chiếu lỗ hổng kỹ năng của đội và phân công có giải thích.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onLoadDemo}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-700/80 dark:bg-blue-950/70 dark:text-blue-200 dark:hover:bg-blue-900/70 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>Thử demo HACK@HUSTLY</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Tài liệu cuộc thi (PDF hoặc văn bản)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nội dung tải lên được xử lý thuần túy như dữ liệu trích xuất, không thực thi lệnh ẩn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeBriefText(DEMO_BRIEF_TEXT)}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap"
            >
              Điền nhanh văn bản đề HACK@HUSTLY
            </button>
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
            <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  <Upload className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {uploadedFileName ? uploadedFileName : 'Tải lên Booklet hoặc đề bài PDF'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Định dạng .pdf · Giới hạn tối đa 10 MB
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                  id="brief-pdf-input"
                />
                <label
                  htmlFor="brief-pdf-input"
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  {uploadedFileName ? 'Đổi tệp PDF' : 'Chọn tệp PDF'}
                </label>
                {uploadedFileName && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeUploadedFile(null, null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Gỡ tệp
                  </button>
                )}
              </div>
            </div>
            {fileError && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{fileError}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="brief-textarea" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Hoặc dán trực tiếp nội dung đề bài, rubric, deadline
            </label>
            <textarea
              id="brief-textarea"
              rows={9}
              value={rawBriefText}
              onChange={(e) => onChangeBriefText(e.target.value)}
              placeholder="Dán mô tả cuộc thi, tiêu chí chấm điểm (rubric), sản phẩm cần nộp (deliverables) và các mốc thời hạn..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Hỗ trợ kết hợp cả PDF lẫn ghi chú bổ sung.</span>
              <span className="font-mono tabular-nums">
                {rawBriefText.length.toLocaleString('vi-VN')} / 120.000 ký tự
              </span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div className="space-y-1">
                  <div className="font-semibold text-red-900 dark:text-red-100">Không thể phân tích bằng Gemini AI</div>
                  <p className="text-xs leading-relaxed text-red-800 dark:text-red-200">{errorMessage}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onFallbackToDemo}
                  className="rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-700 dark:bg-slate-900 dark:text-red-200 dark:hover:bg-red-900/50 whitespace-nowrap"
                >
                  Dùng dữ liệu demo thay thế (không phải kết quả AI trực tiếp)
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onAnalyzeWithAi}
              disabled={!canAnalyze}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang phân tích đề với Gemini...</span>
                </>
              ) : (
                <>
                  <span>Phân tích đề bằng AI</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </section>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
            <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>TeamPilot khác Team Matching ra sao?</span>
          </div>
          <div className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <p>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">Team Matching</strong> giúp bạn tìm đồng đội phù hợp trước khi bắt đầu.
            </p>
            <p>
              <strong className="font-semibold text-slate-900 dark:text-slate-100">TeamPilot</strong> đồng hành ngay sau khi đội đã thành hình:
            </p>
            <ul className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <li>01. Đọc đề và trích rubric có trích dẫn nguồn đối chứng.</li>
              <li>02. Chấm mức độ Đủ / Mỏng / Thiếu cho từng kỹ năng của đội.</li>
              <li>03. Chỉ ra điểm rubric bị rủi ro và gợi ý quay lại Team Matching nếu thiếu người.</li>
              <li>04. Phân việc kèm lý do rõ ràng, cảnh báo nếu đổi người gây quá tải.</li>
              <li>05. Canh tiến độ Kanban và chốt checklist nộp bài trước giờ khóa cổng.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
