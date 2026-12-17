import { AlertTriangle } from 'lucide-react';

interface AiFeedbackProps {
  status: string;
  isLoading: boolean;
  error: string | null;
  errorTitle: string;
  errorNote?: string;
  onFallbackToDemo?: () => void;
}

export function AiFeedback({ status, isLoading, error, errorTitle, errorNote, onFallbackToDemo }: AiFeedbackProps) {
  return (
    <>
      <div role="status" className={isLoading ? 'rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200' : 'sr-only'}>
        {status}
      </div>
      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
          <div>
            <p><strong>{errorTitle}</strong> {error}</p>
            {errorNote && <p className="mt-1">{errorNote}</p>}
            {onFallbackToDemo && (
              <button type="button" onClick={onFallbackToDemo} className="mt-2 rounded font-semibold underline">
                Thay đề và đội bằng dữ liệu giả lập HACK@HUSTLY
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
