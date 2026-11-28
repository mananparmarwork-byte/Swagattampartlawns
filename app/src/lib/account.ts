import { requireSupabase } from '@/lib/supabase';

export const MIN_PASSWORD_LENGTH = 8;

export type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string };

// A simple, friendly strength hint (length + mix of letters, numbers and symbols). It never blocks a save by itself.
export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: '' };
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  const capped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  return { score: capped, label: ['Too short', 'Weak', 'Okay', 'Good', 'Strong'][capped] };
}

function friendlyMessage(message: string): string {
  if (/different from the old password|same as the old/i.test(message)) return 'The new password must be different from the current one.';
  if (/at least \d+ characters/i.test(message)) return `The new password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Please wait a few minutes and try again.';
  if (/weak|easy to guess|pwned/i.test(message)) return 'That password is too easy to guess. Please choose a stronger one.';
  return message || 'The password could not be changed. Please try again.';
}

/**
 * Changes the password of the admin who is signed in.
 * 1. The current password is checked by signing in again with it (so a stranger on an unlocked phone cannot change it).
 * 2. The new password is saved with Supabase Auth.
 * 3. Every OTHER device that was signed in is signed out (this device stays signed in).
 */
export async function changeAdminPassword(currentPassword: string, newPassword: string): Promise<void> {
  const client = requireSupabase();
  const { data: sessionData } = await client.auth.getSession();
  const email = sessionData.session?.user.email;
  if (!email) throw new Error('Your session has ended. Please sign in again.');

  const { error: verifyError } = await client.auth.signInWithPassword({ email, password: currentPassword });
  if (verifyError) {
    if (/rate limit|too many/i.test(verifyError.message)) throw new Error('Too many attempts. Please wait a few minutes and try again.');
    throw new Error('The current password is not correct.');
  }

  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw new Error(friendlyMessage(error.message));

  // Best effort: log out the other devices. If it fails the password is still changed.
  try { await client.auth.signOut({ scope: 'others' }); } catch { /* ignore */ }
}
