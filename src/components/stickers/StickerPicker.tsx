import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, ShieldCheck, Smile, Sticker, Upload, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ModerationOutcomeError, stageLabel, UploadStage } from '../../lib/mediaModeration';
import { listApprovedStickers, listMyStickers, uploadModeratedSticker } from '../../services/sticker.service';
import { StickerItem } from '../../types/database';
import { Badge, Button, Modal } from '../ui/primitives';
import { ModerationFeedbackBanner } from '../moderation/ModerationModals';

export function StickerPicker({
  selected,
  onSelect,
  buttonLabel = 'Sticker',
}: {
  selected: StickerItem | null;
  onSelect: (sticker: StickerItem | null) => void;
  buttonLabel?: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'browse' | 'upload'>('browse');

  const [stickerName, setStickerName] = useState('');
  const [stickerTags, setStickerTags] = useState('');
  const [stage, setStage] = useState<UploadStage>('idle');
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);
  const [plainError, setPlainError] = useState('');
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState('');

  const { data: approvedStickers = [], isLoading } = useQuery({
    queryKey: ['stickers', 'approved'],
    queryFn: listApprovedStickers,
    enabled: open,
  });

  const { data: myStickers = [] } = useQuery({
    queryKey: ['stickers', 'mine', user?.id],
    queryFn: () => listMyStickers(user!.id),
    enabled: open && Boolean(user?.id),
  });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setModError(null);
    setPlainError('');
    setUploadSuccessMsg('');

    try {
      const tags = stickerTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await uploadModeratedSticker({
        userId: user.id,
        file,
        name: stickerName.trim() || 'Community Sticker',
        tags,
        onStageChange: setStage,
      });

      queryClient.invalidateQueries({ queryKey: ['stickers'] });
      setStickerName('');
      setStickerTags('');
      setStage('idle');

      if (res.status === 'approved') {
        setUploadSuccessMsg('Sticker passed strict adult-safety screening and is live in the library!');
        setTab('browse');
      } else if (res.status === 'quarantined') {
        setUploadSuccessMsg(res.reason || 'Sticker held privately for moderator safety verification.');
        setTab('browse');
      }
    } catch (err) {
      setStage('idle');
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setPlainError(err instanceof Error ? err.message : 'Sticker upload failed.');
      }
    }
  };

  const isBusy =
    stage === 'validating' ||
    stage === 'uploading_quarantine' ||
    stage === 'scanning_ai';

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
      >
        <Sticker className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>{selected ? 'Change sticker' : buttonLabel}</span>
      </button>

      {selected && selected.public_url && (
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
          <img
            src={selected.public_url}
            alt={selected.name}
            className="w-7 h-7 object-contain rounded"
          />
          <span className="text-[12px] font-medium text-[var(--ink-primary)]">{selected.name}</span>
          <button
            type="button"
            aria-label="Remove selected sticker"
            onClick={() => onSelect(null)}
            className="text-[var(--ink-muted)] hover:text-red-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Community Stickers"
        subtitle="Attach safe community stickers or upload a new one. Adult/NSFW stickers are strictly blocked."
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={tab === 'browse' ? 'primary' : 'secondary'}
              onClick={() => setTab('browse')}
            >
              <Smile className="w-3.5 h-3.5" />
              <span>Browse ({approvedStickers.length})</span>
            </Button>
            {user && (
              <Button
                size="sm"
                variant={tab === 'upload' ? 'primary' : 'secondary'}
                onClick={() => setTab('upload')}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Sticker</span>
              </Button>
            )}
          </div>

          {uploadSuccessMsg && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-[12.5px] text-emerald-400">
              {uploadSuccessMsg}
            </div>
          )}

          {tab === 'browse' ? (
            <div className="flex flex-col gap-4 max-h-80 overflow-y-auto pr-1">
              {isLoading ? (
                <p className="text-[13px] text-[var(--ink-muted)]">Loading moderated stickers...</p>
              ) : approvedStickers.length === 0 ? (
                <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-5 text-center text-[13px] text-[var(--ink-muted)]">
                  No community stickers uploaded yet. Switch to <strong>Upload Sticker</strong> to share the first safe sticker!
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {approvedStickers.map((st) =>
                    st.public_url ? (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          onSelect(st);
                          setOpen(false);
                        }}
                        className="group flex flex-col items-center gap-1.5 p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent)] transition-all"
                      >
                        <img
                          src={st.public_url}
                          alt={st.name}
                          className="w-16 h-16 object-contain rounded-lg group-hover:scale-105 transition-transform"
                        />
                        <span className="text-[11px] text-[var(--ink-secondary)] truncate w-full text-center">
                          {st.name}
                        </span>
                      </button>
                    ) : null
                  )}
                </div>
              )}

              {myStickers.filter((s) => s.moderation_status !== 'approved').length > 0 && (
                <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                    Your recent sticker submissions
                  </span>
                  {myStickers
                    .filter((s) => s.moderation_status !== 'approved')
                    .slice(0, 4)
                    .map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 text-[12px] rounded-lg bg-[var(--bg-elevated)] px-3 py-2 border border-[var(--border-hairline)]"
                      >
                        <span className="text-[var(--ink-primary)] truncate">{s.name}</span>
                        <Badge variant={s.moderation_status === 'quarantined' ? 'muted' : 'error'}>
                          {s.moderation_status}
                        </Badge>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex items-start gap-2.5 text-[12.5px] text-[var(--ink-secondary)]">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>
                  Every sticker is quarantined and scanned for nudity, adult/NSFW art, hentai, and child safety before entering the sticker library.
                </span>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Sticker name</span>
                <input
                  type="text"
                  required
                  value={stickerName}
                  onChange={(e) => setStickerName(e.target.value)}
                  placeholder="e.g., Eureka Spark, Thinking Owl"
                  className="editorial-input px-3.5 py-2 text-[13.5px]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Tags (comma separated, optional)</span>
                <input
                  type="text"
                  value={stickerTags}
                  onChange={(e) => setStickerTags(e.target.value)}
                  placeholder="reaction, science, curiosity"
                  className="editorial-input px-3.5 py-2 text-[13.5px]"
                />
              </label>

              {modError && (
                <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />
              )}
              {plainError && (
                <p className="text-[12.5px] text-red-400">{plainError}</p>
              )}

              <label className="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] text-[13px] font-semibold hover:opacity-90 transition-opacity">
                {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{isBusy ? stageLabel(stage) : 'Choose PNG / WebP / GIF Sticker (Max 5 MB)'}</span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/gif,image/jpeg"
                  disabled={isBusy}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
