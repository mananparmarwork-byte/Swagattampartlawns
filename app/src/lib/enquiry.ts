import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EventSlots } from '@/lib/booking';
import { isSupabaseConfigured, requireSupabase } from '@/lib/supabase';

// The customer enquiry link. Needs supabase/07-enquiry-link-drafts.sql.

export const ENQUIRY_PATH = 'enquiry';
export const ENQUIRY_EVENT_TYPES = ['Wedding', 'Reception', 'Engagement', 'Birthday', 'Anniversary', 'Corporate', 'Other'];

/** The link to give to customers, e.g. https://swagattampartylawns.in/enquiry */
export function enquiryLink(): string {
  if (typeof window === 'undefined') return `/${ENQUIRY_PATH}`;
  return `${window.location.origin}${import.meta.env.BASE_URL}${ENQUIRY_PATH}`;
}

export type EnquiryInput = {
  name: string;
  mobile: string;
  email: string;
  eventType: string;
  guests: number;
  dates: string[];
  slots: EventSlots;
  note: string;
  /** hidden trap field for robots: must stay empty */
  website: string;
};

const MISSING_SQL = 'Online enquiries are not switched on yet. Please call us.';

/** Sends the customer's details. Resolves to the request number (e.g. ENQ-281126-0004). */
export async function submitEnquiry(input: EnquiryInput): Promise<string> {
  const { data, error } = await requireSupabase().rpc('submit_enquiry', {
    p: {
      name: input.name.trim(),
      mobile: input.mobile.trim(),
      email: input.email.trim(),
      eventType: input.eventType.trim(),
      guests: String(input.guests),
      dates: input.dates,
      slots: input.slots,
      note: input.note.trim(),
      website: input.website,
    },
  });
  if (error) {
    if (/schema cache|could not find the function|does not exist/i.test(error.message)) throw new Error(MISSING_SQL);
    throw new Error(error.message || 'We could not send your request. Please try again.');
  }
  return String(data ?? '');
}

export const getEnquiryOpenQueryKey = () => ['supabase', 'enquiry-open'] as const;

/** Is the link switched on? (If the table does not exist yet, the link is treated as on.) */
export function useEnquiryOpen() {
  return useQuery<{ open: boolean; available: boolean }>({
    queryKey: getEnquiryOpenQueryKey(),
    queryFn: async () => {
      if (!isSupabaseConfigured) return { open: false, available: false };
      const { data, error } = await requireSupabase().from('enquiry_settings').select('open').eq('id', 'default').maybeSingle();
      if (error) return { open: true, available: false };
      return { open: data ? Boolean(data.open) : true, available: true };
    },
    staleTime: 15_000,
    retry: false,
  });
}

/** Admin only: switch the link on or off. */
export function useSetEnquiryOpen() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, boolean>({
    mutationFn: async (open) => {
      const { error } = await requireSupabase()
        .from('enquiry_settings')
        .upsert({ id: 'default', open, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      if (error) throw new Error('Could not change this. Run supabase/07-enquiry-link-drafts.sql in the Supabase SQL Editor first.');
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getEnquiryOpenQueryKey() }); },
  });
}
