import { useEffect, useRef, useState } from 'react';
import {
  Film,
  ImagePlus,
  Loader2,
  MapPin,
  Music2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  deleteMediaFromStorage,
  formatBytes,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  startMediaUpload,
  type ActiveMediaUpload,
  type UploadProgressSnapshot,
} from '../services/storageUpload';
import type { ContentKind, MediaKind } from '../types';

interface CreateViewProps {
  initialKind?: ContentKind;
  onPublished: (kind: ContentKind) => void;
}

const MAX_CAPTION = 500;
const SUGGESTED_TAGS = ['#nightmode', '#minimal', '#street', '#film', '#citylife', '#timepass'];

export function CreateView({ initialKind = 'post', onPublished }: CreateViewProps) {
  const { currentUser, publishContent, showToast } = useApp();
  const [contentKind, setContentKind] = useState<ContentKind>(initialKind);
  const [mediaKind, setMediaKind] = useState<MediaKind>('image');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [audioLabel, setAudioLabel] = useState('');
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStage, setUploadStage] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [progress, setProgress] = useState<UploadProgressSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadRef = useRef<ActiveMediaUpload | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isBusy = uploadStage !== 'idle';

  useEffect(() => {
    setContentKind(initialKind);
  }, [initialKind]);

  useEffect(() => {
    previewUrlRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (activeUploadRef.current) {
        activeUploadRef.current.cancel();
        activeUploadRef.current = null;
      }
    };
  }, []);

  const handleFilePicked = (file: File | undefined) => {
    if (!file || isBusy) return;
    setError(null);

    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      setError('Please select a photo (JPG, PNG, WebP) or video (MP4, WebM, MOV).');
      return;
    }

    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      setError(
        isVideo
          ? `Videos must be ${formatBytes(MAX_VIDEO_BYTES)} or smaller.`
          : `Photos must be ${formatBytes(MAX_IMAGE_BYTES)} or smaller.`
      );
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setMediaKind(isVideo ? 'video' : 'image');
    setPreviewUrl(URL.createObjectURL(file));
    if (isVideo && contentKind === 'post') {
      setContentKind('reel');
    }
  };

  const resetFileInputs = () => {
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const clearSelection = () => {
    if (isBusy) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    setProgress(null);
    setError(null);
    resetFileInputs();
  };

  const handleCancelUpload = () => {
    if (activeUploadRef.current) {
      activeUploadRef.current.cancel();
      activeUploadRef.current = null;
    }
    setUploadStage('idle');
    setProgress(null);
    setError('Upload canceled.');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setError('Please sign in before publishing.');
      return;
    }
    if (!selectedFile) {
      setError('Choose a photo or video from your gallery before publishing.');
      return;
    }
    if (isBusy) return;

    setError(null);
    setUploadStage('uploading');
    setProgress({
      percent: 0,
      bytesTransferred: 0,
      totalBytes: selectedFile.size,
    });

    const upload = startMediaUpload(selectedFile, {
      userId: currentUser.id,
      kind: contentKind,
      onProgress: (snap) => setProgress(snap),
    });
    activeUploadRef.current = upload;

    try {
      const result = await upload.promise;
      activeUploadRef.current = null;
      setUploadStage('saving');

      const saved = await publishContent({
        kind: contentKind,
        mediaKind,
        mediaUrl: result.downloadUrl,
        storagePath: result.storagePath,
        caption,
        location,
        audioLabel: contentKind === 'reel' ? audioLabel : undefined,
        commentsDisabled: contentKind === 'story' ? false : commentsDisabled,
      });

      if (!saved.ok) {
        // Avoid leaving orphaned uploaded media when Firestore rejects the document
        void deleteMediaFromStorage(result.storagePath);
        const msg = saved.error || 'Could not save post details to Firestore.';
        setError(msg);
        showToast(msg, 'error');
        return;
      }

      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setSelectedFile(null);
      setProgress(null);
      setCaption('');
      setLocation('');
      setAudioLabel('');
      setCommentsDisabled(false);
      resetFileInputs();
      onPublished(contentKind);
    } catch (err) {
      activeUploadRef.current = null;
      const msg = err instanceof Error ? err.message : 'Upload failed. Please try again.';
      setError(msg);
      if (msg !== 'Upload canceled.') {
        showToast(msg, 'error');
      }
    } finally {
      setUploadStage('idle');
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 md:px-6 pt-5 pt-safe md:pt-8 pb-28 md:pb-12">
      <header className="mb-6">
        <h1 className="font-display font-bold text-2xl text-white tracking-tight">Create</h1>
        <p className="text-sm text-[#8B95A8] mt-1">
          Share a photo, reel, or story with your followers.
        </p>
      </header>

      {/* Target format switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0E131D] border border-white/[0.08] mb-6">
        {(
          [
            { id: 'post', label: 'Feed post' },
            { id: 'reel', label: 'Reel' },
            { id: 'story', label: 'Story' },
          ] as { id: ContentKind; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={isBusy}
            onClick={() => setContentKind(item.id)}
            className={`px-4 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
              contentKind === item.id
                ? 'bg-[#3987FF] text-white'
                : 'text-[#9BA5B7] hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <form onSubmit={handlePublish} className="grid grid-cols-1 md:grid-cols-[1.1fr_1fr] gap-6">
        {/* Media Dropzone / Preview */}
        <div className="space-y-3">
          {/* Separate photo & video inputs improve mobile gallery compatibility */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
            className="hidden"
          />

          {previewUrl && selectedFile ? (
            <>
              <div className="relative rounded-2xl overflow-hidden bg-[#0E131D] border border-white/[0.08] aspect-[4/5] md:aspect-square flex items-center justify-center">
                {mediaKind === 'video' ? (
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={previewUrl}
                    alt="Upload preview"
                    className="w-full h-full object-cover"
                  />
                )}
                {!isBusy && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    aria-label="Remove selected media"
                    className="absolute top-3 right-3 w-11 h-11 rounded-full bg-black/70 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 px-1 text-xs text-[#9BA5B7]">
                <span className="truncate font-medium text-[#E4E9F2]">{selectedFile.name}</span>
                <span className="shrink-0 tabular-nums font-mono text-[11px] text-[#6C7689]">
                  {mediaKind === 'video' ? 'VIDEO' : 'PHOTO'} · {formatBytes(selectedFile.size)}
                </span>
              </div>
            </>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePicked(e.dataTransfer.files?.[0]);
              }}
              className={`w-full aspect-[4/4] md:aspect-square rounded-2xl border border-dashed flex flex-col items-center justify-center gap-4 p-6 text-center transition-colors ${
                isDragging
                  ? 'border-[#3987FF] bg-[#3987FF]/10'
                  : 'border-white/20 bg-[#0E131D]'
              }`}
            >
              <span className="w-14 h-14 rounded-2xl bg-[#141B29] border border-white/[0.08] flex items-center justify-center text-[#3987FF]">
                <Upload className="w-6 h-6" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">Upload from your gallery</p>
                <p className="text-xs text-[#6C7689] mt-1">
                  Pick a photo or video below, or drag and drop on desktop
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full max-w-xs pt-1">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#3987FF]/15 hover:bg-[#3987FF]/25 border border-[#3987FF]/40 text-xs font-semibold text-[#F2F5FB] flex items-center justify-center gap-2 transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[#3987FF]" />
                  Choose Photo
                </button>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-semibold text-[#F2F5FB] flex items-center justify-center gap-2 transition-colors"
                >
                  <Film className="w-4 h-4 text-[#3987FF]" />
                  Choose Video
                </button>
              </div>
              <p className="text-[11px] text-[#6C7689] tabular-nums">
                Photos up to {formatBytes(MAX_IMAGE_BYTES)} · Videos up to {formatBytes(MAX_VIDEO_BYTES)}
              </p>
            </div>
          )}

          {/* Replace media shortcuts on mobile/desktop when preview is loaded */}
          {previewUrl && !isBusy && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0E131D] hover:bg-[#141B29] border border-white/[0.08] text-xs font-medium text-[#9BA5B7] hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#3987FF]" />
                Swap photo
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0E131D] hover:bg-[#141B29] border border-white/[0.08] text-xs font-medium text-[#9BA5B7] hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                <Film className="w-3.5 h-3.5 text-[#3987FF]" />
                Swap video
              </button>
            </div>
          )}
        </div>

        {/* Details Column */}
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="create-caption" className="text-xs font-medium text-[#9BA5B7]">
                Caption
              </label>
              <span className="text-[11px] text-[#6C7689] tabular-nums">
                {caption.length}/{MAX_CAPTION}
              </span>
            </div>
            <textarea
              id="create-caption"
              value={caption}
              disabled={isBusy}
              onChange={(e) => setCaption(e.target.value.slice(0, MAX_CAPTION))}
              rows={4}
              placeholder="Write a caption for your post..."
              className="w-full p-3.5 rounded-xl bg-[#0E131D] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none resize-none leading-relaxed disabled:opacity-60"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {SUGGESTED_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setCaption((prev) =>
                      prev.includes(tag)
                        ? prev
                        : `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${tag}`.slice(
                            0,
                            MAX_CAPTION
                          )
                    )
                  }
                  className="text-xs text-[#9BA5B7] hover:text-[#3987FF] transition-colors disabled:opacity-50"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {contentKind !== 'story' && (
            <div>
              <label
                htmlFor="create-location"
                className="block text-xs font-medium text-[#9BA5B7] mb-1.5"
              >
                Location (optional)
              </label>
              <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-[#0E131D] border border-white/[0.08] focus-within:border-[#3987FF]">
                <MapPin className="w-4 h-4 text-[#6C7689] shrink-0" />
                <input
                  id="create-location"
                  type="text"
                  disabled={isBusy}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={60}
                  placeholder="Add city or spot"
                  className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          )}

          {contentKind === 'reel' && (
            <div>
              <label
                htmlFor="create-audio"
                className="block text-xs font-medium text-[#9BA5B7] mb-1.5"
              >
                Audio label (optional)
              </label>
              <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-[#0E131D] border border-white/[0.08] focus-within:border-[#3987FF]">
                <Music2 className="w-4 h-4 text-[#6C7689] shrink-0" />
                <input
                  id="create-audio"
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
          )}

          {contentKind !== 'story' && (
            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer min-h-[44px]">
              <div>
                <p className="text-sm font-medium text-white">Turn off commenting</p>
                <p className="text-xs text-[#6C7689]">Hide the comment button on this item</p>
              </div>
              <input
                type="checkbox"
                disabled={isBusy}
                checked={commentsDisabled}
                onChange={(e) => setCommentsDisabled(e.target.checked)}
                className="w-4 h-4 accent-[#3987FF]"
              />
            </label>
          )}

          {/* Live Firebase Storage Upload Progress */}
          {isBusy && (
            <div className="rounded-xl bg-[#0E131D] border border-[#3987FF]/30 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Loader2 className="w-3.5 h-3.5 text-[#3987FF] animate-spin" />
                  {uploadStage === 'saving'
                    ? 'Saving post details...'
                    : `Uploading ${mediaKind === 'video' ? 'video' : 'photo'}...`}
                </div>
                <span className="text-xs font-mono font-semibold text-[#3987FF] tabular-nums">
                  {uploadStage === 'saving' ? '100%' : `${progress?.percent ?? 0}%`}
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#3987FF] transition-all duration-150"
                  style={{
                    width: `${uploadStage === 'saving' ? 100 : (progress?.percent ?? 0)}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#9BA5B7] tabular-nums">
                <span>
                  {progress
                    ? `${formatBytes(progress.bytesTransferred)} / ${formatBytes(progress.totalBytes)}`
                    : 'Preparing upload...'}
                </span>
                {uploadStage === 'uploading' && (
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="text-red-400 hover:text-red-300 font-semibold min-h-[28px] px-1"
                  >
                    Cancel upload
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5 leading-relaxed"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isBusy || !selectedFile}
            className="w-full min-h-[48px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] disabled:bg-white/10 disabled:text-[#6C7689] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {uploadStage === 'saving'
              ? 'Saving...'
              : uploadStage === 'uploading'
                ? `Uploading ${progress?.percent ?? 0}%`
                : contentKind === 'reel'
                  ? 'Publish reel'
                  : contentKind === 'story'
                    ? 'Add to story'
                    : 'Publish post'}
          </button>

          <p className="text-[11px] text-[#6C7689] leading-relaxed">
            Photos and videos upload directly to Firebase Storage and post details save to Cloud
            Firestore so your feed syncs across devices.
          </p>
        </div>
      </form>
    </div>
  );
}
