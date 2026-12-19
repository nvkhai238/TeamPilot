import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, FileSearch, Loader2, Play, ShieldAlert, Upload } from 'lucide-react';
import { StepHeader } from './StepHeader.tsx';
import { DEMO_BRIEF_TEXT } from '../data/demoHackHustly.ts';
import type { AiTrace } from '../types/teampilot.ts';
import { MAX_TEXT_CHARS, readPdfUpload } from '../utils/briefUpload.ts';

interface StepImportBriefProps {
  rawBriefText: string;
  uploadedFileName: string | null;
  onChangeBriefText: (text: string) => void;
  onChangeUploadedFile: (fileName: string | null, base64: string | null) => void;
  pdfBase64: string | null;
  isAnalyzing: boolean;
  errorMessage: string | null;
  trace?: AiTrace;
  onAnalyzeWithAi: () => void;
  onLoadDemo: () => void;
}

export function StepImportBrief({
  rawBriefText,
  uploadedFileName,
  onChangeBriefText,
  onChangeUploadedFile,
  pdfBase64,
  isAnalyzing,
  errorMessage,
  trace,
  onAnalyzeWithAi,
  onLoadDemo,
}: StepImportBriefProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [isReadingFile, setIsReadingFile] = useState(false);

  const processFile = async (file: File) => {
    onChangeUploadedFile(null, null);
    setFileError(null);

    setIsReadingFile(true);
    const result = await readPdfUpload(file);
    setIsReadingFile(false);
    if ('error' in result) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFileError(result.error);
    } else {
      onChangeUploadedFile(result.fileName, result.pdfBase64);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (isAnalyzing) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const briefLength = rawBriefText.trim().length;
  const isTextTooLong = briefLength > MAX_TEXT_CHARS;
  const hasBrief = Boolean(briefLength || pdfBase64);
  const canAnalyze = hasBrief && !isTextTooLong && !isReadingFile && !isAnalyzing;

  return (
    <div className="space-y-5">
      <StepHeader title="Nhập đề bài" description="Tải lên PDF, dán đề bài hoặc kết hợp cả hai để AI đối chiếu yêu cầu, rubric và hạn nộp." trace={trace}>
        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isAnalyzing}
          className={hasBrief || isReadingFile ? 'action-secondary' : 'action-primary'}
        >
          <Play className="size-4 shrink-0" aria-hidden="true" />
          Thử demo HACK@HUSTLY
        </button>
      </StepHeader>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section aria-label="Tài liệu cuộc thi" className="surface-card space-y-4 p-4 sm:p-6 lg:col-span-8">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isAnalyzing) setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDraggingFile(false);
          }}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
            isDraggingFile
              ? 'border-blue-500 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/50'
              : uploadedFileName
              ? 'border-emerald-400/70 bg-emerald-50/40 dark:border-emerald-700/80 dark:bg-emerald-950/25'
              : 'border-slate-300 bg-slate-50/90 hover:border-blue-400/70 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-blue-600/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                uploadedFileName
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}>
                {uploadedFileName ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
              </div>
              <div>
                <div className="wrap-anywhere text-sm font-medium text-slate-900 dark:text-slate-100" role="status">
                  {isReadingFile
                    ? 'Đang đọc tệp PDF...'
                    : isDraggingFile
                    ? 'Thả tệp PDF vào đây để tải lên'
                    : uploadedFileName
                    ? `Đã đính kèm: ${uploadedFileName} (AI sẽ đọc trực tiếp tệp này)`
                    : 'Kéo thả hoặc chọn tệp đề bài PDF (tùy chọn)'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Định dạng .pdf · Tối đa 3 MB
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                disabled={isAnalyzing}
                className="peer sr-only"
                id="brief-pdf-input"
              />
              <label
                htmlFor="brief-pdf-input"
                className="action-secondary cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 peer-disabled:pointer-events-none peer-disabled:opacity-50 dark:peer-focus-visible:outline-blue-400"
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
                  className="action-secondary"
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
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <label htmlFor="brief-textarea" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Nội dung đề bài hoặc ghi chú bổ sung <span className="font-normal text-slate-500 dark:text-slate-400">(tùy chọn nếu đã tải PDF)</span>
            </label>
            <button
              type="button"
              onClick={() => onChangeBriefText(DEMO_BRIEF_TEXT)}
              disabled={isAnalyzing}
              className="min-h-9 rounded text-sm font-medium text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-300"
            >
              Điền đề mẫu HACK@HUSTLY
            </button>
          </div>
          <textarea
            id="brief-textarea"
            rows={6}
            aria-describedby="brief-privacy brief-text-count"
            aria-invalid={isTextTooLong || undefined}
            value={rawBriefText}
            readOnly={isAnalyzing}
            onChange={(e) => onChangeBriefText(e.target.value)}
            placeholder="Dán nội dung đề bài hoặc thêm thông báo đính chính của BTC để AI đối chiếu cùng tệp PDF."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <div className="flex flex-wrap justify-between gap-x-3 text-xs text-slate-600 dark:text-slate-400">
            <p id="brief-privacy">Chỉ dùng đề công khai. Nội dung gửi đi sẽ được dịch vụ AI xử lý.</p>
            <p id="brief-text-count" className="ml-auto tabular-nums">
              {briefLength.toLocaleString('vi-VN')} / {MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự
            </p>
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
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
            {isAnalyzing ? 'AI đang đọc đề và trích xuất yêu cầu.' : !hasBrief && !isReadingFile && 'Chọn PDF hoặc dán nội dung để phân tích.'}
          </p>
          <button
            type="button"
            onClick={onAnalyzeWithAi}
            disabled={!canAnalyze}
            className={hasBrief ? 'action-primary' : 'action-secondary'}
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang phân tích đề</span>
              </>
            ) : (
              <>
                <span>{errorMessage ? 'Thử phân tích lại' : 'Phân tích đề bằng AI'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
        </section>

        <aside
          aria-label="Tóm tắt quy trình TeamPilot"
          className="surface-card space-y-4 p-4 sm:p-5 lg:col-span-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quy trình kiểm soát sau khi lập đội
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Biến đề bài thành kế hoạch khả thi và canh nộp đúng hạn qua 3 chặng kiểm chứng:
            </p>
          </div>

          <ol className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-300">
                <FileSearch className="size-3.5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">1. Đọc đề & phát hiện mâu thuẫn</div>
                <p className="mt-0.5">Trích xuất Rubric, sản phẩm nộp, kỹ năng cần có và cảnh báo hạn chót xung đột kèm nguồn trích dẫn.</p>
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/80 dark:bg-amber-950/70 dark:text-amber-300">
                <ShieldAlert className="size-3.5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">2. Đối chiếu Skill Gap theo Rubric</div>
                <p className="mt-0.5">Đo mức Đủ / Mỏng / Thiếu trên từng thành viên và tính điểm Rubric có nguy cơ bị ảnh hưởng.</p>
              </div>
            </li>
            <li className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/70 dark:text-emerald-300">
                <ClipboardCheck className="size-3.5" aria-hidden="true" />
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">3. Phân công có giải thích & canh nộp</div>
                <p className="mt-0.5">Cảnh báo tức thì khi quá tải giờ rảnh hoặc lệch kỹ năng, theo dõi Kanban và rà soát Checklist nộp bài.</p>
              </div>
            </li>
          </ol>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            Hỗ trợ tệp PDF tối đa <strong className="text-slate-800 dark:text-slate-200">3 MB</strong> hoặc văn bản tới{' '}
            <strong className="text-slate-800 dark:text-slate-200">120.000 ký tự</strong>. Không gian làm việc được lưu cục bộ trên trình duyệt này.
          </div>
        </aside>
      </div>
    </div>
  );
}
