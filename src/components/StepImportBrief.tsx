import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, FileText, Loader2, Play, Upload } from 'lucide-react';
import { DEMO_BRIEF_TEXT } from '../data/demoHackHustly.ts';
import { hasPdfMarkers, MAX_PDF_BYTES, MAX_TEXT_CHARS } from '../utils/briefUpload.ts';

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

  const [isReadingFile, setIsReadingFile] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    onChangeUploadedFile(null, null);
    setFileError(null);

    let validationError: string | null = null;
    if (file.size === 0) {
      validationError = 'Tệp PDF đang rỗng. Vui lòng chọn tệp hợp lệ.';
    } else if (file.size > MAX_PDF_BYTES) {
      validationError = 'Tệp vượt quá giới hạn 10 MB. Vui lòng nén nhỏ hơn hoặc dán văn bản.';
    } else if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      validationError = 'Chỉ hỗ trợ tệp định dạng PDF (.pdf).';
    }
    if (validationError) {
      input.value = '';
      setFileError(validationError);
      setIsReadingFile(false);
      return;
    }

    const stillSelected = () => fileInputRef.current?.files?.[0] === file;
    setIsReadingFile(true);
    try {
      const [header, trailer] = await Promise.all([
        file.slice(0, 8).arrayBuffer(),
        file.slice(-1024).arrayBuffer(),
      ]);
      if (!stillSelected()) return;
      if (!hasPdfMarkers(new Uint8Array(header), new Uint8Array(trailer))) {
        throw new Error('Tệp tải lên không đúng định dạng PDF hợp lệ.');
      }
      const pdfDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject();
        reader.onerror = () => reject();
        reader.readAsDataURL(file);
      });
      if (stillSelected()) {
        onChangeUploadedFile(file.name, pdfDataUrl.slice(pdfDataUrl.indexOf(',') + 1));
      }
    } catch (err) {
      if (stillSelected()) {
        input.value = '';
        setFileError(err instanceof Error ? err.message : 'Không đọc được tệp trên trình duyệt. Vui lòng thử lại.');
        setIsReadingFile(false);
      }
    } finally {
      if (stillSelected()) setIsReadingFile(false);
    }
  };

  const briefLength = rawBriefText.trim().length;
  const isTextTooLong = briefLength > MAX_TEXT_CHARS;
  const canAnalyze = Boolean(briefLength || pdfBase64) && !isTextTooLong && !isReadingFile && !isAnalyzing;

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
              disabled={isAnalyzing}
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
                    {isReadingFile ? 'Đang đọc tệp PDF...' : uploadedFileName || 'Tải lên Booklet hoặc đề bài PDF'}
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
                  disabled={isAnalyzing}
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
                    disabled={isAnalyzing}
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
              readOnly={isAnalyzing}
              onChange={(e) => onChangeBriefText(e.target.value)}
              placeholder="Dán mô tả cuộc thi, tiêu chí chấm điểm (rubric), sản phẩm cần nộp (deliverables) và các mốc thời hạn..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Hỗ trợ kết hợp cả PDF lẫn ghi chú bổ sung.</span>
              <span className="font-mono tabular-nums">
                {briefLength.toLocaleString('vi-VN')} / {MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự
              </span>
            </div>
          </div>

          {isTextTooLong && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              Văn bản vượt quá giới hạn. Vui lòng rút gọn trước khi phân tích.
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div className="space-y-1">
                  <div className="font-semibold text-red-900 dark:text-red-100">Không thể phân tích bằng AI</div>
                  <p className="text-xs leading-relaxed text-red-800 dark:text-red-200">{errorMessage}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onFallbackToDemo}
                  className="rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-700 dark:bg-slate-900 dark:text-red-200 dark:hover:bg-red-900/50 whitespace-nowrap"
                >
                  Dùng dữ liệu giả lập HACK@HUSTLY thay cho đề hiện tại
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
                  <span>Đang phân tích đề bằng AI...</span>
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
