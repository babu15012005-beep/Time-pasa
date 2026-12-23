import { useEffect, useRef, useState } from 'react';
import {
  Film,
  Loader2,
  MapPin,
  Music2,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteMediaFromStorage,
  formatBytes,
  MAX_VIDEO_BYTES,
  startMediaUpload,
  type ActiveMediaUpload,
  type UploadProgressSnapshot,
} from '../services/storageUpload';

interface ReelUploadModalProps {
  onClose: () => void;
  onUploaded: () => void;
}

const MAX_CAPTION = 500;

export function ReelUploadModal({ onClose, onUploaded }: ReelUploadModalProps) {
  const { currentUser, publishContent, showToast } = useApp();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [audioLabel, setAudioLabel] = useState('');
  const [stage, setStage] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [progress, setProgress] = useState<UploadProgressSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadRef = useRef<ActiveMediaUpload | null>(null);
  const previewRef = useRef<string | null>(null);

  const isBusy = stage !== 'idle';

  useEffect(() => {
    previewRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      if (activeUploadRef.current) {
        activeUploadRef.current.cancel();
        activeUploadRef.current = null;
      }
    };
  }, []);

  const handleVideoPicked = (file: File | undefined) => {
    if (!file || isBusy) return;
    setError(null);
    if (!file.type.startsWith('video/')) {
      setError('Please select a video file (MP4, WebM, or MOV).');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError(`Videos must be ${formatBytes(MAX_VIDEO_BYTES)} or smaller.`);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleCancelUpload = () => {
    if (activeUploadRef.current) {
      activeUploadRef.current.cancel();
      activeUploadRef.current = null;
    }
    setStage('idle');
    setProgress(null);
    setError('Upload canceled.');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setError('Please sign in to upload a reel.');
      return;
    }
    if (!selectedFile) {
      setError('Select a short video from your gallery first.');
      return;
    }
    if (isBusy) return;

    setError(null);
    setStage('uploading');
    setProgress({ percent: 0, bytesTransferred: 0, totalBytes: selectedFile.size });

    const upload = startMediaUpload(selectedFile, {
      userId: currentUser.id,
      kind: 'reel',
      onProgress: (snap) => setProgress(snap),
    });
    activeUploadRef.current = upload;

    try {
      const result = await upload.promise;
      activeUploadRef.current = null;
      setStage('saving');

      const saved = await publishContent({
        kind: 'reel',
        mediaKind: 'video',
        mediaUrl: result.downloadUrl,
        storagePath: result.storagePath,
        caption,
        location,
        audioLabel: audioLabel || 'Original audio',
        commentsDisabled: false,
      });

      if (!saved.ok) {
        void deleteMediaFromStorage(result.storagePath);
        const msg = saved.error || 'Could not save reel details to Firestore.';
        setError(msg);
        showToast(msg, 'error');
        return;
      }

      onUploaded();
      onClose();
    } catch (err) {
      activeUploadRef.current = null;
      const msg = err instanceof Error ? err.message : 'Upload failed. Please try again.';
      setError(msg);
      if (msg !== 'Upload canceled.') showToast(msg, 'error');
    } finally {
      setStage('idle');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
      onClick={() => !isBusy && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Upload reel"
    >
      <form
        onSubmit={(e) => void handlePublish(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg max-h-[92vh] bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-3" />

        <header className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-[#3987FF]" />
            <h2 className="font-display font-semibold text-base text-white">Upload Reel</h2>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close reel upload"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => handleVideoPicked(e.target.files?.[0])}
            className="hidden"
          />

          {previewUrl && selectedFile ? (
            <div className="space-y-2">
              <div className="relative mx-auto w-full max-w-[260px] aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-white/[0.1]">
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="w-full h-full object-cover"
                />
                {!isBusy && (
                  <button
                    type="button"
                    onClick={() => {
                      if (previewUrl) URL.revokeObjectURL(previewUrl);
                      setPreviewUrl(null);
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Remove video"
                    className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-black/70 flex items-center justify-center text-white hover:bg-black"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-center text-[11px] text-[#6C7689] font-mono tabular-nums truncate">
                {selectedFile.name} · {formatBytes(selectedFile.size)}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-12 px-6 rounded-2xl border border-dashed border-white/20 bg-[#080B12] hover:border-[#3987FF]/60 flex flex-col items-center justify-center gap-3 text-center transition-colors"
            >
              <span className="w-14 h-14 rounded-2xl bg-[#141B29] border border-white/[0.08] flex items-center justify-center text-[#3987FF]">
                <Film className="w-6 h-6" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Choose video from gallery</p>
                <p className="text-xs text-[#6C7689] mt-1 tabular-nums">
                  Vertical 9:16 recommended · MP4, WebM, MOV up to {formatBytes(MAX_VIDEO_BYTES)}
                </p>
              </div>
            </button>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="reel-caption" className="text-xs font-medium text-[#9BA5B7]">
                Caption
              </label>
              <span className="text-[11px] text-[#6C7689] tabular-nums">
                {caption.length}/{MAX_CAPTION}
              </span>
            </div>
            <textarea
              id="reel-caption"
              value={caption}
              disabled={isBusy}
              onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION))}
              rows={3}
              placeholder="Write a caption for your reel..."
              className="w-full p-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none resize-none disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="reel-location" className="block text-xs font-medium text-[#9BA5B7] mb-1.5">
                Location (optional)
              </label>
              <div className="flex items-center gap-2 h-11 px-3 rounded-xl bg-[#141B29] border border-white/[0.08] focus-within:border-[#3987FF]">
                <MapPin className="w-4 h-4 text-[#6C7689] shrink-0" />
                <input
                  id="reel-location"
                  type="text"
                  disabled={isBusy}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={60}
                  placeholder="City or spot"
                  className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
            <div>
              <label htmlFor="reel-audio" className="block text-xs font-medium text-[#9BA5B7] mb-1.5">
                Audio label (optional)
              </label>
              <div className="flex items-center gap-2 h-11 px-3 rounded-xl bg-[#141B29] border border-white/[0.08] focus-within:border-[#3987FF]">
                <Music2 className="w-4 h-4 text-[#6C7689] shrink-0" />
                <input
                  id="reel-audio"
                  type="text"
                  disabled={isBusy}
                  value={audioLabel}
                  onChange={(e) => setAudioLabel(e.target.value)}
                  maxLength={60}
                  placeholder="Original audio"
                  className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          {isBusy && (
            <div className="rounded-xl bg-[#080B12] border border-[#3987FF]/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 text-[#3987FF] animate-spin" />
                  {stage === 'saving' ? 'Saving reel to Firestore...' : 'Uploading video...'}
                </span>
                <span className="font-mono text-[#3987FF] tabular-nums">
                  {stage === 'saving' ? '100%' : `${progress?.percent ?? 0}%`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-[#3987FF] rounded-full transition-all duration-150"
                  style={{ width: `${stage === 'saving' ? 100 : (progress?.percent ?? 0)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#9BA5B7] tabular-nums">
                <span>
                  {progress
                    ? `${formatBytes(progress.bytesTransferred)} / ${formatBytes(progress.totalBytes)}`
                    : 'Preparing...'}
                </span>
                {stage === 'uploading' && (
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="text-red-400 hover:text-red-300 font-semibold"
                  >
                    Cancel upload
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}
        </div>

        <footer className="p-4 border-t border-white/[0.08] flex gap-2.5 pb-safe bg-[#0B0F18]">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] text-sm font-semibold text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isBusy || !selectedFile}
            className="flex-1 min-h-[44px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] disabled:bg-white/10 disabled:text-[#6C7689] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {stage === 'saving'
              ? 'Saving...'
              : stage === 'uploading'
                ? `Uploading ${progress?.percent ?? 0}%`
                : 'Publish Reel'}
          </button>
        </footer>
      </form>
    </div>
  );
}
