import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, MessageCircle, X } from 'lucide-react';
import { enquiryLink, useEnquiryOpen, useSetEnquiryOpen } from '@/lib/enquiry';
import { UpiQr } from '@/components/upi-qr';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the old way */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

// Admin -> "Share link". The link customers open to send their event details; each request lands in Drafts.
export function ShareLinkPanel({ onClose }: { onClose: () => void }) {
  const link = enquiryLink();
  const openQuery = useEnquiryOpen();
  const setOpen = useSetEnquiryOpen();
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async () => {
    const ok = await copyText(link);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2200);
  };

  const shareText = `Hello! Please fill in your event details here and we will send you a quotation for Swagattam Party Lawns: ${link}`;
  const isOpen = openQuery.data?.open ?? true;
  const switchAvailable = openQuery.data?.available ?? false;

  const toggle = () => {
    setProblem('');
    setOpen.mutate(!isOpen, { onError: (error) => setProblem(error.message) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d2e25]/45 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} data-testid="overlay-share-link">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#fffdf8] p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-label="Share link" data-testid="panel-share-link">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a5b47]">Customer enquiry</p>
            <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#263b31]">Share link</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-[#706e67] hover:bg-[#f2e8d3]" data-testid="button-close-share-link"><X size={18} /></button>
        </div>

        <p className="mt-3 text-sm leading-6 text-[#7a776e]">Send this link to a customer. They fill in their name, mobile, event, date and guests, and press Send. Their request then appears in <strong>Drafts</strong> on this page, ready for you to complete the quotation.</p>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#e3d8c9] bg-white p-1.5 pl-3">
          <Link2 size={16} className="shrink-0 text-[#9a5b47]" />
          <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#263b31] outline-none" aria-label="Enquiry link" data-testid="input-share-link" />
          <button type="button" onClick={() => void copy()} className="admin-primary shrink-0" data-testid="button-copy-share-link">{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy'}</button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer" className="admin-secondary flex items-center gap-2" data-testid="link-share-whatsapp"><MessageCircle size={15} /> Share on WhatsApp</a>
          <a href={link} target="_blank" rel="noreferrer" className="admin-secondary flex items-center gap-2" data-testid="link-open-enquiry"><ExternalLink size={15} /> Open the form</a>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex justify-center"><UpiQr value={link} className="h-36 w-36" /></div>
          <p className="text-xs leading-5 text-[#77736D]">Print this QR code for the counter, the invitation cards or your social media. Customers scan it with the phone camera and the form opens.</p>
        </div>

        <div className="mt-5 rounded-xl border border-[#eee6d9] bg-white p-4">
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-bold text-[#263b31]">Accept new enquiries</span>
              <span className="mt-0.5 block text-xs text-[#77736D]">{isOpen ? 'The link is ON. Customers can send requests.' : 'The link is OFF. Customers see a message to call you.'}</span>
            </span>
            <input type="checkbox" checked={isOpen} disabled={!switchAvailable || setOpen.isPending} onChange={toggle} className="mt-1 size-5 shrink-0 accent-[#864936]" data-testid="input-enquiries-open" />
          </label>
          {!openQuery.isLoading && !switchAvailable && <p className="mt-3 rounded-lg bg-[#fff6dd] px-3 py-2 text-xs text-[#7a5a14]">To use the ON / OFF switch and to receive enquiries, run the file <strong>supabase/07-enquiry-link-drafts.sql</strong> once in the Supabase SQL Editor.</p>}
          {problem && <p className="mt-3 rounded-lg bg-[#fff7f3] px-3 py-2 text-xs text-[#73483b]" role="alert">{problem}</p>}
        </div>
      </div>
    </div>
  );
}
