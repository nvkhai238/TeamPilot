import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Loader2, Play, Upload } from 'lucide-react';
import { StepHeader } from './StepHeader.tsx';
import { DEMO_BRIEF_TEXT } from '../data/demoHackHustly.ts';
import type { AiTrace } from '../types/teampilot.ts';
import { hasPdfMarkers, MAX_PDF_BYTES, MAX_TEXT_CHARS } from '../utils/briefUpload.ts';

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
      validationError = 'Tệp vượt quá giới hạn 3 MB. Vui lòng nén nhỏ hơn hoặc dán văn bản.';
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
  const hasBrief = Boolean(briefLength || pdfBase64);
  const canAnalyze = hasBrief && !isTextTooLong && !isReadingFile && !isAnalyzing;

  return (
    <div className="space-y-5">
      <StepHeader title="Nhập đề bài" description="Tải lên PDF hoặc dán đề bài để AI trích xuất yêu cầu, rubric và hạn nộp." trace={trace}>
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

      <section aria-label="Tài liệu cuộc thi" className="max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <div className="wrap-anywhere text-sm font-medium text-slate-900 dark:text-slate-100" role="status">
                  {isReadingFile ? 'Đang đọc tệp PDF...' : uploadedFileName || 'Đề bài PDF'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Tối đa 3 MB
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
              Nội dung đề bài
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
            placeholder="Dán đề bài hoặc thêm ghi chú cho tệp PDF."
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
    </div>
  );
}
