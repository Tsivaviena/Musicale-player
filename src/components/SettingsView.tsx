import { memo } from 'react';
import { motion } from 'framer-motion';
import { Minus, Monitor, Moon, Plus, RotateCcw, Sun } from 'lucide-react';
import type {
  AppSettings,
  LyricsDisplayStyle,
  LyricsMode,
  RhythmIntensity,
  ThemeMode,
} from '../types/music';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onReset: () => void;
  onShowInstallGuide?: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-[var(--text-primary)]">{label}</p>
        <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 rounded-full transition-colors duration-200 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
          checked ? 'bg-[var(--ink-control)]' : 'bg-[var(--bg-surface-muted)]'
        }`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 34 }}
          className={`absolute top-1 left-1 h-5 w-5 rounded-full shadow-sm ${
            checked ? 'bg-[var(--ink-control-text)] translate-x-5' : 'bg-[var(--bg-surface)] translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export const SettingsView = memo(function SettingsView({
  settings,
  onUpdate,
  onReset,
  canInstallPwa,
  onInstallPwa,
}: SettingsViewProps) {
  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Monitor }> = [
    { id: 'system', label: 'Système', icon: Monitor },
    { id: 'light', label: 'Clair', icon: Sun },
    { id: 'dark', label: 'Sombre', icon: Moon },
  ];

  const lyricsModes: Array<{ id: LyricsMode; label: string }> = [
    { id: 'auto', label: 'Auto' },
    { id: 'online', label: 'En ligne' },
    { id: 'offline', label: 'Hors ligne' },
  ];

  const lyricsStyles: Array<{ id: LyricsDisplayStyle; label: string }> = [
    { id: 'karaoke', label: 'Karaoké' },
    { id: 'text', label: 'Texte' },
  ];

  const rhythmOptions: Array<{ id: RhythmIntensity; label: string }> = [
    { id: 'subtle', label: 'Subtile' },
    { id: 'balanced', label: 'Équilibrée' },
    { id: 'expressive', label: 'Expressive' },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
          Paramètres
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Apparence, paroles dynamiques et intégration système Tucana
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 md:p-6">
        <h2 className="font-display text-[15px] font-semibold text-[var(--text-primary)] mb-4">
          Apparence
        </h2>

        <div className="grid grid-cols-3 gap-2 mb-5">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ theme: opt.id })}
                className={`relative flex flex-col items-center gap-2 py-3.5 px-2 rounded-2xl border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--text-primary)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          <ToggleRow
            label="Transitions fluides"
            description="Animations continues entre les écrans et le lecteur"
            checked={settings.fluidTransitions}
            onChange={(fluidTransitions) => onUpdate({ fluidTransitions })}
          />
          <ToggleRow
            label="Pochettes automatiques"
            description="Récupération douce des visuels pour les pistes locales"
            checked={settings.autoArtwork}
            onChange={(autoArtwork) => onUpdate({ autoArtwork })}
          />
        </div>
      </section>

      {/* Lyrics */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 md:p-6">
        <h2 className="font-display text-[15px] font-semibold text-[var(--text-primary)] mb-2">
          Paroles dynamiques
        </h2>

        <div className="divide-y divide-[var(--border-subtle)]">
          <ToggleRow
            label="Activer les paroles"
            description="Affichage synchronisé au rythme dans le lecteur"
            checked={settings.lyricsEnabled}
            onChange={(lyricsEnabled) => onUpdate({ lyricsEnabled })}
          />

          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Source des paroles
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                Recherche automatique en ligne ou moteur hors ligne
              </p>
            </div>
            <div className="inline-flex p-1 rounded-full bg-[var(--bg-surface-muted)] self-start">
              {lyricsModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ lyricsMode: m.id })}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    settings.lyricsMode === m.id
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {settings.lyricsMode === m.id && (
                    <motion.span
                      layoutId="lyrics-mode-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Affichage des paroles
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                Karaoké progressif mot à mot ou lecture texte épurée
              </p>
            </div>
            <div className="inline-flex p-1 rounded-full bg-[var(--bg-surface-muted)] self-start">
              {lyricsStyles.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdate({ lyricsDisplayStyle: st.id })}
                  className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    settings.lyricsDisplayStyle === st.id
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {settings.lyricsDisplayStyle === st.id && (
                    <motion.span
                      layoutId="lyrics-style-settings-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{st.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Synchronisation des paroles
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                Ajuster l’avance ou le retard de la progression
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="Retarder les paroles de 0,5 seconde"
                onClick={() =>
                  onUpdate({
                    lyricsOffsetSec:
                      Math.round(Math.max(-5, settings.lyricsOffsetSec - 0.5) * 10) / 10,
                  })
                }
                className="h-8 w-8 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[46px] text-center text-xs font-mono tabular-nums text-[var(--text-primary)]">
                {Math.abs(settings.lyricsOffsetSec) < 0.05
                  ? '0.0s'
                  : `${settings.lyricsOffsetSec > 0 ? '+' : ''}${settings.lyricsOffsetSec.toFixed(1)}s`}
              </span>
              <button
                type="button"
                aria-label="Avancer les paroles de 0,5 seconde"
                onClick={() =>
                  onUpdate({
                    lyricsOffsetSec:
                      Math.round(Math.min(5, settings.lyricsOffsetSec + 0.5) * 10) / 10,
                  })
                }
                className="h-8 w-8 rounded-full flex items-center justify-center bg-[var(--bg-surface-muted)] text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Animation rythmique
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                Amplitude du mouvement sur la ligne active
              </p>
            </div>
            <div className="inline-flex p-1 rounded-full bg-[var(--bg-surface-muted)] self-start">
              {rhythmOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdate({ rhythmIntensity: opt.id })}
                  className={`relative px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    settings.rhythmIntensity === opt.id
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {settings.rhythmIntensity === opt.id && (
                    <motion.span
                      layoutId="rhythm-intensity-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-surface)] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* System integration */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 md:p-6">
        <h2 className="font-display text-[15px] font-semibold text-[var(--text-primary)] mb-2">
          Système & Notifications
        </h2>
        <div className="divide-y divide-[var(--border-subtle)]">
          <ToggleRow
            label="Îlot dynamique"
            description="Capsule de lecture compacte façon ROM custom"
            checked={settings.dynamicIslandEnabled}
            onChange={(dynamicIslandEnabled) => onUpdate({ dynamicIslandEnabled })}
          />
          <ToggleRow
            label="Contrôles système (MediaSession)"
            description="Affiche la piste dans les notifications Android et l’écran verrouillé"
            checked={settings.systemNotificationsEnabled}
            onChange={(systemNotificationsEnabled) =>
              onUpdate({ systemNotificationsEnabled })
            }
          />
          <ToggleRow
            label="Enchaînement doux"
            description="Transitions fluides entre les pistes de la file"
            checked={settings.crossfadeEnabled}
            onChange={(crossfadeEnabled) => onUpdate({ crossfadeEnabled })}
          />
        </div>
      </section>

      {/* Install & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-6">
        {canInstallPwa && (
          <button
            type="button"
            onClick={onInstallPwa}
            className="px-4 py-2.5 rounded-full text-xs font-medium bg-[var(--ink-control)] text-[var(--ink-control-text)] hover:opacity-90 transition-opacity cursor-pointer"
          >
            Installer l’application
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Réinitialiser les données locales
        </button>
      </div>
    </div>
  );
});
