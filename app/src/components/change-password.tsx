import { useState, type ReactNode } from 'react';
import { BadgeCheck, CircleAlert, KeyRound, Loader2 } from 'lucide-react';
import { MIN_PASSWORD_LENGTH, changeAdminPassword, passwordStrength } from '@/lib/account';

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-[#263b31]">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[11px] text-[#a13d32]">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-[#77736D]">{hint}</span> : null}
    </label>
  );
}

const BAR_COLORS = ['#e5ddd0', '#c4553f', '#d9962f', '#7aa05a', '#2f6b44'];

// Settings -> Change password. Used inside the admin Settings panel.
export function ChangePasswordSection() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const strength = passwordStrength(next);
  const tooShort = next.length > 0 && next.length < MIN_PASSWORD_LENGTH;
  const mismatch = again.length > 0 && next !== again;
  const same = next.length > 0 && next === current;
  const canSave = !busy && current.length > 0 && next.length >= MIN_PASSWORD_LENGTH && next === again && !same;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setMessage(null);
    try {
      await changeAdminPassword(current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      setShow(false);
      setMessage({ kind: 'ok', text: 'Your password was changed. Use the new password the next time you sign in. Other devices were signed out.' });
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'The password could not be changed.' });
    } finally {
      setBusy(false);
    }
  };

  const input = 'field-control h-11 w-full rounded-xl px-3 text-sm';
  const type = show ? 'text' : 'password';

  return (
    <section className="admin-panel rounded-2xl border border-[#e3d8c9] bg-[#fffdf8] p-4 sm:p-5" data-testid="section-change-password">
      <div className="border-b border-[#eee6d9] pb-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#9a5b47]">Security</p>
        <h2 className="mt-2 font-serif text-2xl font-semibold text-[#263b31]">Change password</h2>
        <p className="mt-1 max-w-2xl text-sm text-[#7a776e]">This is the password you use to sign in to this admin panel. Choose something only you know. Do not share it on WhatsApp.</p>
      </div>

      <form
        className="mt-5 max-w-md space-y-4"
        onSubmit={(event) => { event.preventDefault(); void save(); }}
        data-testid="form-change-password"
      >
        <Field label="Current password">
          <input type={type} value={current} onChange={(e) => { setCurrent(e.target.value); setMessage(null); }} autoComplete="current-password" className={input} data-testid="input-current-password" />
        </Field>

        <Field
          label="New password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters. A mix of letters, numbers and symbols is best.`}
          error={tooShort ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : same ? 'The new password must be different from the current one.' : undefined}
        >
          <input type={type} value={next} onChange={(e) => { setNext(e.target.value); setMessage(null); }} autoComplete="new-password" className={input} data-testid="input-new-password" />
        </Field>

        {next && (
          <div aria-live="polite" data-testid="meter-password-strength">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((step) => (
                <span key={step} className="h-1.5 flex-1 rounded-full transition-colors" style={{ background: strength.score >= step ? BAR_COLORS[strength.score] : BAR_COLORS[0] }} />
              ))}
            </div>
            <p className="mt-1 text-[11px] font-semibold text-[#5f655e]">Strength: {strength.label}</p>
          </div>
        )}

        <Field label="Type the new password again" error={mismatch ? 'The two passwords are not the same.' : undefined}>
          <input type={type} value={again} onChange={(e) => { setAgain(e.target.value); setMessage(null); }} autoComplete="new-password" className={input} data-testid="input-confirm-password" />
        </Field>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#5f655e]">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="size-4 accent-[#864936]" data-testid="input-show-passwords" />
          Show passwords
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!canSave} className="admin-primary" data-testid="button-change-password">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} {busy ? 'Changing…' : 'Change password'}
          </button>
        </div>

        {message && (
          <p
            className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${message.kind === 'ok' ? 'bg-[#e8f3ea] text-[#2f6b44]' : 'bg-[#fff7f3] text-[#73483b]'}`}
            role={message.kind === 'error' ? 'alert' : 'status'}
            data-testid="status-change-password"
          >
            {message.kind === 'ok' ? <BadgeCheck size={15} className="mt-px shrink-0" /> : <CircleAlert size={15} className="mt-px shrink-0" />}
            <span>{message.text}</span>
          </p>
        )}
      </form>
    </section>
  );
}
