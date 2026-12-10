import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { supabase } from './supabase';

/** The login on this phone: undefined while it's being read, null when signed out. */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    // Fires once straight away with the saved login.
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match an account.',
  user_already_exists: 'There’s already an account with that email. Sign in instead.',
  email_exists: 'There’s already an account with that email. Sign in instead.',
  weak_password: 'Pick a stronger password: at least 8 characters.',
  email_address_invalid: 'That email address doesn’t look right.',
  validation_failed: 'That email address doesn’t look right.',
  email_not_confirmed: 'Open the link in the email we sent you first, then sign in.',
  over_email_send_rate_limit: 'Too many emails sent for now. Try again in an hour.',
  email_address_not_authorized: 'Password emails aren’t set up for everyone yet. Ask whoever gave you the app.',
  over_request_rate_limit: 'Too many tries. Wait a minute and try again.',
  otp_expired: 'That code is wrong or has expired.',
  same_password: 'That’s already your password.',
};
export function authMessage(e: unknown) {
  const { code = '', message = '', status } = (e ?? {}) as { code?: string; message?: string; status?: number };
  if (MESSAGES[code]) return MESSAGES[code];
  if (status === 0 || /network|fetch/i.test(message)) return 'No connection. Check your internet and try again.';
  console.log('Account problem:', e);
  return 'Something went wrong. Try again.';
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** False when the project asks people to confirm their email first. */
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase!.auth.signUp({ email: email.trim(), password });
  if (error) throw error;
  return !!data.session;
}

/** Google in a browser page. False when it was closed without finishing. */
export async function signInWithGoogle() {
  const redirectTo = Linking.createURL('auth');
  const { data, error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  if (Platform.OS === 'web') { window.location.assign(data.url); return false; }
  const r = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (r.type !== 'success') return false;
  const q = new URL(r.url).searchParams, code = q.get('code');
  if (!code) throw new Error(q.get('error_description') ?? 'Google sign-in sent nothing back');
  const done = await supabase!.auth.exchangeCodeForSession(code);
  if (done.error) throw done.error;
  return true;
}

/** Turn on once an email service is connected and the reset email shows the code (docs/SUPABASE.md). */
export const RESET_READY: boolean = false;

/** Forgotten password: emails a 6-digit code, then `finishReset` signs in with it and sets the new password. */
export async function startReset(email: string) {
  const { error } = await supabase!.auth.resetPasswordForEmail(email.trim());
  if (error) throw error;
}
export async function finishReset(email: string, code: string, password: string) {
  const r = await supabase!.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
  if (r.error) throw r.error;
  const { error } = await supabase!.auth.updateUser({ password });
  if (error) throw error;
}

/* ---------- handle ---------- */
export const HANDLE = /^[a-z0-9_]{3,20}$/;
export async function getHandle(userId: string) {
  const { data, error } = await supabase!.from('profiles').select('handle').eq('id', userId).maybeSingle();
  if (error) throw error;
  return (data?.handle as string | undefined) ?? null;
}
/** False when someone else has it. */
export async function claimHandle(userId: string, handle: string) {
  const { error } = await supabase!.from('profiles').insert({ id: userId, handle });
  if (error?.code === '23505') return (await getHandle(userId)) === handle;
  if (error) throw error;
  return true;
}
