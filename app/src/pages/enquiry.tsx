import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDays, Check, CircleAlert, Clock3, Loader2, Send, Sparkles, UsersRound, X } from 'lucide-react';
import { useBookedSlots, formatEventDates } from '@/lib/supabase-queries';
import { isRangeComplete, isRangeValid, isFullDayBooked, rangesOverlap, rangesText, type EventSlots, type TimeRange } from '@/lib/booking';
import { MOBILE_HINT, MOBILE_PLACEHOLDER, cleanMobileInput, isValidMobile, mobileError } from '@/lib/phone';
import { ENQUIRY_EVENT_TYPES, submitEnquiry, useEnquiryOpen } from '@/lib/enquiry';
import { isSupabaseConfigured } from '@/lib/supabase';
import { ClockTimePicker } from '@/components/clock-time-picker';

const BANQUET_NAME = 'Swagattam Party Lawns';
const BRAND_LOGO = `${import.meta.env.BASE_URL}swagattam-logo.webp`;
const MAX_DATES = 10;

type Errors = Partial<Record<'name' | 'mobile' | 'email' | 'eventType' | 'otherEventType' | 'guests' | 'dates', string>>;

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const isAddable = (value: string, dates: string[]) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= todayISO() && !dates.includes(value) && dates.length < MAX_DATES;

function Field({ label, required, error, hint, children }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-[#263b31]">{label}{required && <span className="text-[#a13d32]"> *</span>}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-[#a13d32]" role="alert">{error}</span> : hint ? <span className="mt-1 block text-[11px] text-[#77736D]">{hint}</span> : null}
    </label>
  );
}

function PageShell({ children }: { children: ReactNode }) {
  useEffect(() => { document.title = `Request a quotation · ${BANQUET_NAME}`; }, []);
  return (
    <div className="estimator-app estimator-shell min-h-[100dvh]">
      <header className="brand-header">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-5 py-4 sm:px-8">
          <span className="brand-logo-frame"><img src={BRAND_LOGO} alt={`${BANQUET_NAME} logo`} className="brand-logo" /></span>
          <div className="min-w-0">
            <p className="brand-header__title font-serif text-base font-semibold leading-tight sm:text-lg">{BANQUET_NAME}</p>
            <p className="brand-header__subtitle mt-1 font-mono text-[8px] uppercase tracking-[0.16em] sm:text-[9px]">Request a quotation</p>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-16 sm:px-8">{children}</main>
    </div>
  );
}

function Hero() {
  return (
    <section className="page-enter relative mt-6 overflow-hidden rounded-[1.25rem] bg-[#263b31] px-5 py-8 text-[#f9f3e7] shadow-[0_20px_60px_rgba(38,59,49,0.16)] sm:px-9 sm:py-10">
      <div className="absolute -right-14 -top-20 size-60 rounded-full border border-[#d6ae60]/25" />
      <div className="relative">
        <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#e2bf72]"><Sparkles size={13} /> Plan your celebration</p>
        <h1 className="mt-3 font-serif text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">Tell us about your event</h1>
        <p className="mt-3 max-w-md text-sm leading-7 text-[#cbd1c7]">Fill in a few details and send. Our team will call you with a quotation made for your day. It takes about a minute and there is no commitment.</p>
      </div>
    </section>
  );
}

// The event dates, each with an optional From / Till time.
function DatesField({ dates, slots, booked, error, pending, onPending, onDates, onSlots }: {
  dates: string[];
  pending: string;
  onPending: (value: string) => void;
  slots: EventSlots;
  booked: Record<string, TimeRange[]>;
  error?: string;
  onDates: (dates: string[]) => void;
  onSlots: (slots: EventSlots) => void;
}) {
  const canAdd = isAddable(pending, dates);
  const addPending = () => {
    if (!canAdd) return;
    onDates([...dates, pending].sort());
    onPending('');
  };
  const removeDate = (date: string) => {
    onDates(dates.filter((d) => d !== date));
    const rest = { ...slots };
    delete rest[date];
    onSlots(rest);
  };
  const setTime = (date: string, which: 'start' | 'end', time: string) => {
    const current = slots[date] ?? { start: '', end: '' };
    onSlots({ ...slots, [date]: { ...current, [which]: time } });
  };
  const clearTime = (date: string) => {
    const rest = { ...slots };
    delete rest[date];
    onSlots(rest);
  };

  return (
    <div className="sm:col-span-2">
      <Field label="Event date" required error={error} hint={dates.length ? 'Press "Add another" if your event runs for more than one day.' : `Pick the date and press "Add date". You can add up to ${MAX_DATES} days.`}>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <CalendarDays size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a5b47]" />
            <input
              type="date"
              min={todayISO()}
              value={pending}
              onChange={(e) => onPending(e.target.value)}
              className="field-control h-12 w-full rounded-xl pl-10 pr-3 text-sm"
              aria-label="Event date"
              disabled={dates.length >= MAX_DATES}
              data-testid="input-enquiry-date"
            />
          </div>
          <button type="button" onClick={addPending} disabled={!canAdd} className="admin-secondary h-12 shrink-0 px-4" data-testid="button-enquiry-add-date">{dates.length ? 'Add another' : 'Add date'}</button>
        </div>
      </Field>

      {dates.length > 0 && (
        <ul className="mt-3 space-y-3" data-testid="list-enquiry-dates">
          {dates.map((date) => {
            const range = slots[date];
            const taken = booked[date] ?? [];
            const complete = isRangeComplete(range);
            const clash = complete && isRangeValid(range) ? taken.filter((t) => rangesOverlap(range as TimeRange, t)) : [];
            const hasTime = Boolean(range?.start || range?.end);
            return (
              <li key={date} className="rounded-xl border border-[#e4dacc] bg-white p-3" data-testid={`row-enquiry-date-${date}`}>
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm text-[#263b31]">{formatEventDates([date])}</strong>
                  <button type="button" onClick={() => removeDate(date)} className="icon-button" aria-label={`Remove ${formatEventDates([date])}`}><X size={15} /></button>
                </div>
                <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <div>
                    <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#77736D]"><Clock3 size={12} /> From (optional)</span>
                    <ClockTimePicker value={range?.start ?? ''} onChange={(time) => setTime(date, 'start', time)} title={`Start time · ${formatEventDates([date])}`} defaultValue="18:00" ariaLabel={`Start time on ${formatEventDates([date])}`} />
                  </div>
                  <div>
                    <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#77736D]"><Clock3 size={12} /> Till (optional)</span>
                    <ClockTimePicker value={range?.end ?? ''} onChange={(time) => setTime(date, 'end', time)} endOfDay title={`End time · ${formatEventDates([date])}`} defaultValue="23:00" ariaLabel={`End time on ${formatEventDates([date])}`} />
                  </div>
                  {hasTime ? <button type="button" onClick={() => clearTime(date)} className="mb-1 text-[11px] font-bold text-[#864936] underline">Clear</button> : <span />}
                </div>
                {clash.length > 0 ? (
                  <p className="mt-2 rounded-lg bg-[#fff6dd] px-3 py-2 text-[11px] leading-5 text-[#7a5a14]">The hall is already booked on this date for {rangesText(clash)}. You can still send your request, and we will suggest the best option.</p>
                ) : taken.length > 0 && !complete ? (
                  <p className="mt-2 rounded-lg bg-[#fff6dd] px-3 py-2 text-[11px] leading-5 text-[#7a5a14]">{isFullDayBooked(taken) ? 'This date is already booked for the whole day.' : `Already booked on this date: ${rangesText(taken)}.`} You can still send your request.</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function EnquiryPage() {
  const openQuery = useEnquiryOpen();
  const bookedQuery = useBookedSlots();
  const booked = bookedQuery.data ?? {};

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [eventType, setEventType] = useState('');
  const [otherEventType, setOtherEventType] = useState('');
  const [guests, setGuests] = useState('150');
  const [dates, setDates] = useState<string[]>([]);
  const [pendingDate, setPendingDate] = useState('');
  const [slots, setSlots] = useState<EventSlots>({});
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState(''); // hidden trap field for robots
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sent, setSent] = useState<{ reference: string; name: string; mobile: string } | null>(null);

  const reset = () => {
    setName(''); setMobile(''); setEmail(''); setEventType(''); setOtherEventType(''); setGuests('150');
    setDates([]); setPendingDate(''); setSlots({}); setNote(''); setErrors({}); setSendError(''); setSent(null);
  };

  const validate = (chosen: string[]) => {
    const next: Errors = {};
    if (name.trim().length < 2) next.name = 'Please enter your name.';
    if (!isValidMobile(mobile)) next.mobile = mobileError(mobile);
    if (email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) next.email = 'That e-mail address does not look right.';
    if (!eventType) next.eventType = 'Please choose the type of event.';
    if (eventType === 'Other' && !otherEventType.trim()) next.otherEventType = 'Please tell us the occasion.';
    const guestCount = Number(guests);
    if (!Number.isInteger(guestCount) || guestCount < 1) next.guests = 'Please enter the number of guests.';
    if (chosen.length === 0) next.dates = 'Please choose at least one event date.';
    else {
      const half = chosen.find((d) => Boolean(slots[d]?.start || slots[d]?.end) && !isRangeComplete(slots[d]));
      const bad = chosen.find((d) => isRangeComplete(slots[d]) && !isRangeValid(slots[d]));
      if (half) next.dates = `Enter both From and Till for ${formatEventDates([half])}, or clear the time.`;
      else if (bad) next.dates = `The Till time must be after the From time on ${formatEventDates([bad])}.`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const send = async () => {
    if (sending) return;
    // A date that was picked but not added yet is added for the customer.
    const chosen = isAddable(pendingDate, dates) ? [...dates, pendingDate].sort() : dates;
    if (!validate(chosen)) return;
    setDates(chosen);
    setPendingDate('');
    setSending(true);
    setSendError('');
    try {
      const cleanSlots: EventSlots = {};
      chosen.forEach((d) => { if (isRangeComplete(slots[d]) && isRangeValid(slots[d])) cleanSlots[d] = slots[d]; });
      const reference = await submitEnquiry({
        name,
        mobile,
        email,
        eventType: eventType === 'Other' ? otherEventType.trim() : eventType,
        guests: Number(guests),
        dates: chosen,
        slots: cleanSlots,
        note,
        website,
      });
      setSent({ reference, name: name.trim(), mobile: mobile.trim() });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setSendError(error instanceof Error ? error.message : 'We could not send your request. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const input = 'field-control h-12 w-full rounded-xl px-3 text-sm';

  if (!isSupabaseConfigured) {
    return <PageShell><Hero /><p className="mt-6 rounded-2xl border border-[#e8cfc5] bg-[#fff7f3] p-5 text-sm text-[#73483b]">Online enquiries are not available right now. Please call us directly.</p></PageShell>;
  }

  if (sent) {
    return (
      <PageShell>
        <section className="selection-card page-enter mt-6 rounded-2xl border border-[#e4dacc] p-6 text-center sm:p-9" data-testid="panel-enquiry-sent">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#e8f3ea] text-[#2f6b44]"><Check size={28} /></span>
          <h1 className="mt-4 font-serif text-3xl font-semibold text-[#263b31]">Thank you, {sent.name}!</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#74736c]">We have received your request. Our team will call you on <strong>{sent.mobile}</strong> shortly with your quotation.</p>
          {sent.reference && sent.reference !== 'ENQ-0000' && <p className="mt-4 inline-block rounded-full bg-[#f6efe2] px-4 py-1.5 font-mono text-xs font-bold text-[#864936]">Request no. {sent.reference}</p>}
          <div className="mt-7"><button type="button" onClick={reset} className="admin-secondary" data-testid="button-enquiry-another">Send another request</button></div>
        </section>
      </PageShell>
    );
  }

  if (openQuery.data && !openQuery.data.open) {
    return (
      <PageShell>
        <Hero />
        <p className="mt-6 flex items-start gap-3 rounded-2xl border border-[#e4dacc] bg-[#fffdf8] p-5 text-sm leading-6 text-[#5f655e]" data-testid="status-enquiry-closed"><CircleAlert size={18} className="mt-0.5 shrink-0 text-[#9a5b47]" /> We are not taking online enquiries at the moment. Please call us and we will be happy to help.</p>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Hero />
      <form
        className="selection-card page-enter mt-6 rounded-2xl border border-[#e4dacc] p-4 sm:p-6"
        onSubmit={(event) => { event.preventDefault(); void send(); }}
        noValidate
        data-testid="form-enquiry"
      >
        <div className="mb-5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a5b47]">Your details</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-[#263b31]">Event details</h2>
          <p className="mt-1 text-sm text-[#74736c]">Fields marked * are needed so that we can reach you.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name" required error={errors.name}>
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="e.g. Kavya Mehta" autoComplete="name" className={input} data-testid="input-enquiry-name" />
          </Field>
          <Field label="Mobile number" required error={errors.mobile} hint={MOBILE_HINT}>
            <input value={mobile} onChange={(e) => setMobile(cleanMobileInput(e.target.value))} inputMode="tel" autoComplete="tel" placeholder={MOBILE_PLACEHOLDER} className={input} data-testid="input-enquiry-mobile" />
          </Field>
          <Field label="E-mail (optional)" error={errors.email}>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 120))} autoComplete="email" inputMode="email" placeholder="name@example.com" className={input} data-testid="input-enquiry-email" />
          </Field>
          <Field label="Event type" required error={errors.eventType}>
            <select value={eventType} onChange={(e) => setEventType(e.target.value)} className={input} data-testid="select-enquiry-event-type">
              <option value="">Choose event type</option>
              {ENQUIRY_EVENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </Field>
          {eventType === 'Other' && (
            <Field label="What occasion are you planning?" required error={errors.otherEventType}>
              <input value={otherEventType} onChange={(e) => setOtherEventType(e.target.value.slice(0, 80))} placeholder="e.g. Naming ceremony" maxLength={80} className={input} data-testid="input-enquiry-other-type" />
            </Field>
          )}
          <Field label="Number of guests" required error={errors.guests}>
            <div className="relative">
              <UsersRound size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a5b47]" />
              <input type="number" min="1" step="1" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} className="field-control h-12 w-full rounded-xl pl-10 pr-3 text-sm" data-testid="input-enquiry-guests" />
            </div>
          </Field>

          <DatesField dates={dates} pending={pendingDate} onPending={setPendingDate} slots={slots} booked={booked} error={errors.dates} onDates={setDates} onSlots={setSlots} />

          <div className="sm:col-span-2">
            <Field label="Anything else we should know? (optional)" hint={`${note.length}/500`}>
              <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={3} placeholder="e.g. Pure vegetarian menu, need decoration, parking for 40 cars…" className="field-control w-full rounded-xl px-3 py-3 text-sm" data-testid="input-enquiry-note" />
            </Field>
          </div>
        </div>

        {/* Hidden trap for robots. Real visitors never see or fill this. */}
        <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
          <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
        </div>

        {sendError && <p className="mt-5 flex items-start gap-2 rounded-xl border border-[#e8cfc5] bg-[#fff7f3] p-3 text-sm text-[#73483b]" role="alert" data-testid="status-enquiry-error"><CircleAlert size={16} className="mt-0.5 shrink-0" /> {sendError}</p>}

        <button type="submit" disabled={sending} className="admin-primary mt-6 flex h-12 w-full items-center justify-center gap-2 text-sm" data-testid="button-enquiry-send">
          {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />} {sending ? 'Sending…' : 'Send my request'}
        </button>
        <p className="mt-3 text-center text-[11px] text-[#8a867c]">We only use your details to contact you about this event.</p>
      </form>
    </PageShell>
  );
}

export default EnquiryPage;
