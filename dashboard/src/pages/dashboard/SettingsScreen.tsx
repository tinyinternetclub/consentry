import { Check } from 'lucide-react';
import { DotBackground } from '../../components/ui/DotBackground';
import { THEMES, usePalette } from '../../context/PaletteContext';

interface Props {
  open: boolean;
  onClose: () => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3.5">
      <span className="text-[14px] text-neutral-700 dark:text-neutral-300">{label}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-600 mb-1">
        {title}
      </p>
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {children}
      </div>
    </section>
  );
}

function Toggle({ defaultChecked = false }: { defaultChecked?: boolean }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" defaultChecked={defaultChecked} className="sr-only peer" />
      <div
        className="w-9 h-5 bg-neutral-200 dark:bg-neutral-700 rounded-full peer peer-focus:outline-none transition-colors peer-checked:bg-[var(--palette-accent)]"
      />
      <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

function ThemePicker() {
  const { theme, setThemeId } = usePalette();

  return (
    <div className="grid grid-cols-5 gap-3 pt-1">
      {THEMES.map((t) => {
        const active = t.id === theme.id;
        return (
          <button
            key={t.id}
            disabled={!t.available}
            onClick={() => t.available && setThemeId(t.id)}
            className={`group relative flex flex-col items-center gap-2 rounded-xl p-3 border transition-all
              ${active
                ? 'border-neutral-400 dark:border-neutral-500 bg-neutral-50 dark:bg-neutral-800/60'
                : t.available
                  ? 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer'
                  : 'border-neutral-100 dark:border-neutral-800/50 opacity-40 cursor-not-allowed'
              }`}
          >
            <div className="flex gap-1">
              {t.swatches.map((hex, i) => (
                <span key={i} className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: hex }} />
              ))}
            </div>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-none">
              {t.label}
            </span>
            {active && (
              <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-neutral-700 dark:bg-neutral-300 flex items-center justify-center">
                <Check className="w-2 h-2 text-white dark:text-neutral-900" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default function SettingsScreen({ open, onClose }: Props) {
  return (
    <div
      className={`fixed inset-0 z-[100] transition-all duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <DotBackground>
        <div
          className={`relative min-h-screen flex flex-col transition-transform duration-200 ease-out pt-14 ${
            open ? 'translate-y-0' : 'translate-y-4'
          }`}
        >
          {/* "Settings" heading — plain, no tab indicator */}
          <div className="mt-10 w-full mx-auto max-w-[624px] px-6">
            <span className="inline-block pb-2.5 text-[22px] min-[400px]:text-[25px] sm:text-[28px] font-normal leading-tight tracking-tight text-neutral-900 dark:text-neutral-100">
              Settings
            </span>
          </div>

          {/* Content */}
          <div className="w-full mx-auto max-w-[624px] px-6 pt-10 pb-16 space-y-10">

            <section className="space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-400 dark:text-neutral-600">
                Theme
              </p>
              <ThemePicker />
            </section>

            <Section title="Daemon">
              <Row label="Auto-wrap new servers">
                <Toggle defaultChecked />
              </Row>
              <Row label="Start on login">
                <Toggle />
              </Row>
              <Row label="Daemon status">
                <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-500 dark:text-neutral-400">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--palette-accent)' }} />
                  Running
                </span>
              </Row>
            </Section>

            <Section title="Intent Analysis">
              <Row label="AI risk classification">
                <Toggle defaultChecked />
              </Row>
              <Row label="Provider">
                <span className="text-[13px] text-neutral-500 dark:text-neutral-400">Ollama (local)</span>
              </Row>
              <Row label="Model">
                <span className="text-[13px] text-neutral-500 dark:text-neutral-400">qwen2.5:7b</span>
              </Row>
            </Section>

            <Section title="Policy">
              <Row label="Default policy preset">
                <span className="text-[13px] text-neutral-500 dark:text-neutral-400">Balanced</span>
              </Row>
              <Row label="Denial cooldown">
                <span className="text-[13px] text-neutral-500 dark:text-neutral-400">60 s</span>
              </Row>
            </Section>

            <Section title="Notifications">
              <Row label="Pending consent alerts">
                <Toggle defaultChecked />
              </Row>
              <Row label="High-risk event alerts">
                <Toggle />
              </Row>
            </Section>

            <Section title="About">
              <Row label="Version">
                <span className="text-[13px] text-neutral-400 dark:text-neutral-600 font-mono">0.1.0</span>
              </Row>
              <Row label="API endpoint">
                <span className="text-[13px] text-neutral-400 dark:text-neutral-600 font-mono">localhost:9100</span>
              </Row>
            </Section>

          </div>
        </div>
      </DotBackground>
    </div>
  );
}
