import { CalendarDays, FileText, Inbox, Mail, MessageCircle, PhoneCall, Trash2, UsersRound } from 'lucide-react';
import { formatEventDates, quoteEventDates, type Quote } from '@/lib/supabase-queries';
import { hasAnySlots, timeText } from '@/lib/booking';
import { internationalDigits, whatsappUrl } from '@/lib/phone';

const NEW_WINDOW_MS = 24 * 60 * 60 * 1000;

function receivedText(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function scheduleText(quote: Quote): string {
  const dates = quoteEventDates(quote.customer);
  const slots = quote.customer.eventSlots;
  if (!hasAnySlots(slots)) return `${formatEventDates(dates)} · time not set`;
  return dates.map((date) => `${formatEventDates([date])}: ${timeText(slots?.[date]) || 'time not set'}`).join(' · ');
}

// Customer enquiries that came through the share link. They are "drafts": no services and no price yet.
// "Complete quotation" opens the normal bill form with the customer's details already filled in.
export function DraftEnquiries({ drafts, onDelete, deleting }: { drafts: Quote[]; onDelete: (quote: Quote) => void; deleting?: boolean }) {
  if (drafts.length === 0) {
    return (
      <div className="empty-panel mt-4 py-10" data-testid="empty-drafts">
        <Inbox size={22} />
        <h2>No new enquiries</h2>
        <p>When a customer fills in your share link, their request will appear here.</p>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3" data-testid="list-drafts">
      <p className="text-xs leading-5 text-[#7a776e]">These customers filled in your share link. Call them, then press <strong>Complete quotation</strong> to enter the bill number and choose the services. Drafts are not counted as bookings or income.</p>
      {drafts.map((quote) => {
        const phone = internationalDigits(quote.customer.mobile);
        const isNew = Date.now() - new Date(quote.createdAt).getTime() < NEW_WINDOW_MS;
        const email = quote.pricing.contactEmail?.trim();
        const note = quote.pricing.enquiryNote?.trim();
        const message = `Hello ${quote.customer.name}, thank you for your enquiry at Swagattam Party Lawns for your ${quote.customer.eventType} (${formatEventDates(quoteEventDates(quote.customer))}). We will share your quotation shortly.`;
        return (
          <article key={quote.reference} className="rounded-xl border border-[#e3d8c9] bg-white p-4" data-testid={`card-draft-${quote.reference}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-base text-[#2e4437]">{quote.customer.name}</strong>
                  {isNew && <span className="rounded-full bg-[#C86B45] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white">New</span>}
                </div>
                <p className="mt-1 text-xs text-[#858178]">Received {receivedText(quote.createdAt)} · {quote.reference}</p>
              </div>
              <span className="rounded-full bg-[#fbeee6] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#864936]">Draft</span>
            </div>

            <div className="mt-3 grid gap-2 text-sm text-[#34483c] sm:grid-cols-2">
              <p className="flex items-center gap-2"><FileText size={14} className="shrink-0 text-[#9a5b47]" /> {quote.customer.eventType}</p>
              <p className="flex items-center gap-2"><UsersRound size={14} className="shrink-0 text-[#9a5b47]" /> {quote.customer.guests.toLocaleString('en-IN')} guests</p>
              <p className="flex items-start gap-2 sm:col-span-2"><CalendarDays size={14} className="mt-0.5 shrink-0 text-[#9a5b47]" /> <span>{scheduleText(quote)}</span></p>
              <p className="flex items-center gap-2"><PhoneCall size={14} className="shrink-0 text-[#9a5b47]" /> {quote.customer.mobile}</p>
              {email && <p className="flex items-center gap-2 break-all"><Mail size={14} className="shrink-0 text-[#9a5b47]" /> {email}</p>}
            </div>

            {note && <p className="mt-3 rounded-lg bg-[#f8f2e7] px-3 py-2 text-xs leading-5 text-[#5d4a1f]"><strong>Customer's note:</strong> {note}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a href={`${import.meta.env.BASE_URL}111/?edit=${encodeURIComponent(quote.reference)}`} className="admin-primary flex items-center gap-2" data-testid={`link-complete-${quote.reference}`}><FileText size={15} /> Complete quotation</a>
              {phone && <a href={`tel:+${phone}`} className="admin-secondary flex items-center gap-2" data-testid={`link-call-${quote.reference}`}><PhoneCall size={15} /> Call</a>}
              {phone && <a href={whatsappUrl(quote.customer.mobile, message)} target="_blank" rel="noreferrer" className="admin-secondary flex items-center gap-2" data-testid={`link-whatsapp-${quote.reference}`}><MessageCircle size={15} /> WhatsApp</a>}
              <button type="button" onClick={() => onDelete(quote)} disabled={deleting} className="icon-button danger-hover ml-auto" aria-label={`Delete enquiry from ${quote.customer.name}`} data-testid={`button-delete-draft-${quote.reference}`}><Trash2 size={16} /></button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
