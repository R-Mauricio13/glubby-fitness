import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/** Both values are public by design; what protects the data is the rules in supabase/migrations. Set in `.env`. */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null until the project's address is filled in: the app then simply has no accounts. */
export const supabase = url && key
  ? createClient(url, key, { auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: 'pkce' } })
  : null;

// Renew the login only while the app is open.
if (supabase && Platform.OS !== 'web')
  AppState.addEventListener('change', s => { if (s === 'active') supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh(); });
