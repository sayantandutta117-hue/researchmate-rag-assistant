import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { ProcessingStatus } from '../types';

export function StatusLabel({ status }: { status: ProcessingStatus | string }) {
  switch (status) {
    case 'indexed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Indexed
        </span>
      );
    case 'needs_ocr':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          OCR Required
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Failed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 whitespace-nowrap capitalize">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {status}
        </span>
      );
  }
}
