import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

const REPORT_REASONS = [
  'Spam or misleading content',
  'Harassment or bullying',
  'Hate speech or symbols',
  'Impersonation',
  'Nudity or unsafe media',
  'Copyright or stolen work',
];

interface ReportBlockModalProps {
  targetType: 'user' | 'post' | 'reel' | 'story';
  targetId: string;
  targetUserId: string;
  targetUsername: string;
  onClose: () => void;
}

export function ReportBlockModal({
  targetType,
  targetId,
  targetUserId,
  targetUsername,
  onClose,
}: ReportBlockModalProps) {
  const { submitReport, blockUser } = useApp();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitReport({
      targetType,
      targetId,
      targetUserId,
      reason,
      details: details.trim() || undefined,
    });
    if (alsoBlock) {
      blockUser(targetUserId);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Report"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-md bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl overflow-hidden animate-sheet-up"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-400" />
            <h2 className="font-display font-semibold text-base text-white">
              Report {targetType}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#9BA5B7] leading-relaxed">
            Reporting <span className="text-white font-semibold">@{targetUsername}</span>. Your report is securely saved to Cloud Firestore and visible only to you in Settings.
          </p>

          <div className="space-y-1.5">
            {REPORT_REASONS.map((item) => (
              <label
                key={item}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                  reason === item
                    ? 'border-[#3987FF] bg-[#3987FF]/10 text-white'
                    : 'border-white/[0.08] text-[#9BA5B7] hover:bg-white/[0.04]'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={item}
                  checked={reason === item}
                  onChange={() => setReason(item)}
                  className="accent-[#3987FF]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>

          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={2}
            maxLength={240}
            placeholder="Optional details..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none resize-none"
          />

          <label className="flex items-center gap-3 text-sm text-[#DDE3EE] cursor-pointer">
            <input
              type="checkbox"
              checked={alsoBlock}
              onChange={(e) => setAlsoBlock(e.target.checked)}
              className="w-4 h-4 accent-[#3987FF]"
            />
            Also block @{targetUsername}
          </label>
        </div>

        <div className="p-4 border-t border-white/[0.08] flex gap-2.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-sm font-semibold text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 h-11 rounded-xl bg-red-500 hover:bg-red-400 text-sm font-semibold text-white transition-colors"
          >
            Submit report
          </button>
        </div>
      </form>
    </div>
  );
}
