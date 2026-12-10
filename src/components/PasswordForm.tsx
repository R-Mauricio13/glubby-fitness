import type { User } from '@supabase/supabase-js';
import { useState } from 'react';
import { authMessage, changePassword, startReset } from '@/lib/auth';
import { Btn, Field, Txt } from './ui';

/** Change the password while signed in, or get a reset link when the current one is forgotten. */
export function PasswordForm({ user, onDone, onBack }: { user: User; onDone: () => void; onBack: () => void }) {
  const hasPassword = (user.app_metadata.providers as string[] | undefined)?.includes('email') ?? true;
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg((e as { code?: string }).code === 'invalid_credentials' ? 'That’s not your current password.' : authMessage(e)); }
    setBusy(false);
  };
  return (
    <>
      {hasPassword ? (
        <Field value={current} onChangeText={setCurrent} placeholder="Current password" accessibilityLabel="Current password"
          secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      ) : null}
      <Field value={password} onChangeText={setPassword} placeholder="New password, 8 characters or more" accessibilityLabel="New password"
        secureTextEntry autoCapitalize="none" autoComplete="new-password" />
      <Btn kind="primary" title={busy ? 'One moment…' : 'Save password'} disabled={busy || (hasPassword && !current) || password.length < 8}
        onPress={() => act(async () => { await changePassword(user.email!, hasPassword ? current : null, password); onDone(); })} />
      {hasPassword ? (
        <Btn title="Forgot it? Email me a link" disabled={busy}
          onPress={() => act(async () => { await startReset(user.email!); setMsg(`A link is on its way to ${user.email}. Open it on this phone.`); })} />
      ) : null}
      {msg ? <Txt>{msg}</Txt> : null}
      <Btn kind="ghost" title="Back" disabled={busy} onPress={onBack} />
    </>
  );
}
