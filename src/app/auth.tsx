import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Btn, Card, Field, Screen, Txt } from '@/components/ui';
import { authMessage, endReset, isResetting, openReset, setPassword } from '@/lib/auth';

/**
 * Where browser pages return to. After Google the sign-in finishes in src/lib/auth.ts, so this only passes through;
 * after a "reset password" email it asks for the new password.
 */
export default function Auth() {
  const { code, error_code } = useLocalSearchParams<{ code?: string; error_code?: string }>();
  const [resetting] = useState(isResetting);
  if (!resetting || (!code && !error_code)) return <Redirect href="/account" />;
  return <NewPassword key={code} code={code} problem={error_code} />;
}

function NewPassword({ code, problem }: { code?: string; problem?: string }) {
  const [ready, setReady] = useState(false);
  const [password, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(problem ? authMessage({ code: problem }) : '');

  useEffect(() => {
    if (code) openReset(code).then(() => setReady(true), e => setMsg(authMessage(e)));
  }, [code]);

  const leave = () => { endReset(); router.replace('/account'); };
  const save = async () => {
    setBusy(true); setMsg('');
    try { await setPassword(password); leave(); } catch (e) { setMsg(authMessage(e)); }
    setBusy(false);
  };

  return (
    <Screen>
      <Card>
        <Txt k="h3">Set a new password</Txt>
        {ready ? (
          <>
            <Field value={password} onChangeText={setPass} placeholder="New password, 8 characters or more" accessibilityLabel="New password"
              secureTextEntry autoCapitalize="none" autoComplete="new-password" />
            <Btn kind="primary" title={busy ? 'One moment…' : 'Save password'} disabled={busy || password.length < 8} onPress={save} />
          </>
        ) : !msg ? <Txt k="mute">Checking your link…</Txt> : null}
        {msg ? <Txt>{msg}</Txt> : null}
        {ready ? null : <Btn kind="ghost" title="Back to sign in" onPress={leave} />}
      </Card>
    </Screen>
  );
}
