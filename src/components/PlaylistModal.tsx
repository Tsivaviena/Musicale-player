import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, X } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { ArtworkCover } from './ArtworkCover';

interface PlaylistModalProps {
  open: boolean;
  tracks: Track[];
  isOnline: boolean;
  onClose: () => void;
  onCreate: (playlist: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onGenerateSmart: (prompt: string, useOnline: boolean) => Promise<void>;
}

export function PlaylistModal({
  open,
  tracks,
  isOnline,
  onClose,
  onCreate,
  onGenerateSmart,
}: PlaylistModalProps) {
  const [mode, setMode] = useState<'smart' | 'manual'>('smart');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTrack = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'manual') {
      if (!name.trim()) {
        setError('Indiquez un nom pour votre playlist.');
        return;
      }
      onCreate({
        name: name.trim(),
        description: description.trim() || 'Playlist personnelle',
        trackIds: selectedIds,
        isSmart: false,
      });
      setName('');
      setDescription('');
      setSelectedIds([]);
      onClose();
      return;
    }

    if (!prompt.trim()) {
      setError('Décrivez une ambiance ou un moment d’écoute.');
      return;
    }

    setSubmitting(true);
    try {
      await onGenerateSmart(prompt.trim(), isOnline);
      setPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de créer la playlist.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Nouvelle playlist"
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.22)] max-h-[88vh] flex flex-col"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">Nouvelle playlist</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="h-9 w-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="inline-flex p-1 rounded-full bg-[var(--bg-surface-muted)] self-start mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('smart');
                  setError(null);
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'smart'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Intelligente
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('manual');
                  setError(null);
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'manual'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Manuelle
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4 flex-1 min-h-0">
              {mode === 'smart' ? (
                <div>
                  <label
                    htmlFor="smart-prompt"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Ambiance souhaitée
                  </label>
                  <input
                    id="smart-prompt"
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Ex. Soirée calme sous la pluie, focus du matin..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {['Nuit calme', 'Focus continu', 'Pluie et repos', 'Matin lumineux'].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPrompt(preset)}
                          className="px-3 py-1 rounded-full text-xs bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="playlist-name"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Nom
                      </label>
                      <input
                        id="playlist-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ma sélection"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="playlist-desc"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                      >
                        Note (optionnel)
                      </label>
                      <input
                        id="playlist-desc"
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Courte description"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--border-strong)]"
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto soft-scroll border-t border-[var(--border-subtle)] pt-3">
                    <p className="text-xs text-[var(--text-muted)] mb-2">
                      Choisir des pistes ({selectedIds.length})
                    </p>
                    <div className="space-y-1">
                      {tracks.map((track) => {
                        const checked = selectedIds.includes(track.id);
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => toggleTrack(track.id)}
                            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer text-left"
                          >
                            <ArtworkCover
                              src={track.artworkUrl}
                              alt={track.title}
                              fallbackHue={track.fallbackHue}
                              roundedClass="rounded-lg"
                              className="w-9 h-9"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">{track.title}</p>
                              <p className="text-xs text-[var(--text-secondary)] truncate">
                                {track.artist}
                              </p>
                            </div>
                            <span
                              className={`h-5 w-5 rounded-full flex items-center justify-center border transition-colors ${
                                checked
                                  ? 'bg-[var(--ink-control)] border-[var(--ink-control)] text-[var(--ink-control-text)]'
                                  : 'border-[var(--border-strong)]'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {error && (
                <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-surface-muted)] px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {mode === 'smart' ? 'Composer' : 'Créer'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
