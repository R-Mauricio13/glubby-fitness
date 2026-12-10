import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Btn, Card, Field, Screen, Seg, Txt } from '@/components/ui';
import { setSetting } from '@/db/repo';
import { authMessage, claimHandle, finishReset, getHandle, HANDLE, RESET_READY, signIn, signInWithGoogle, signUp, startReset, useSession } from '@/lib/auth';
import { useApp } from '@/lib/store';
import { accountSummary, isEmpty, joinAccount, linkedUser, pendingChanges, phoneSummary, type AccountSummary } from '@/lib/sync';
import type { Unit } from '@/lib/util';

/**
 * Sign in or create an account. Then, if needed: choose a handle and units, and say what to do when both the phone and
 * the account have data. Leaving halfway is fine: it picks up at the right step next time.
 */
export default function Account() {
  const session = useSession();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={90}>
      <Screen>{session === undefined ? null : session ? <AfterLogin key={session.user.id} userId={session.user.id} /> : <Login />}</Screen>
    </KeyboardAvoidingView>
  );
}

/** Runs an action with a busy flag and a plain-language error. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const act = async (fn: () => Promise<string | void>) => {
    setBusy(true); setMsg('');
    try { setMsg((await fn()) ?? ''); } catch (e) { setMsg(authMessage(e)); }
    setBusy(false);
  };
  return { busy, msg, act };
}

function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, msg, act } = useAction();
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const passOk = mode === 'in' ? password.length > 0 : password.length >= 8;

  const emailBox = (
    <Field value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
  );
  const passBox = (
    <Field value={password} onChangeText={setPassword} placeholder={mode === 'in' ? 'Password' : 'New password, 8 characters or more'} accessibilityLabel="Password"
      secureTextEntry autoCapitalize="none" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
  );

  if (mode === 'reset')
    return (
      <Card>
        <Txt k="h3">Reset your password</Txt>
        <Txt k="mute">{sent ? `We emailed a code to ${email.trim()}. Enter it with a new password.` : 'We’ll email you a code to set a new one.'}</Txt>
        {sent ? (
          <>
            <Field value={code} onChangeText={setCode} placeholder="Code from the email" accessibilityLabel="Code" keyboardType="number-pad" autoComplete="one-time-code" />
            {passBox}
            <Btn kind="primary" title="Set password and sign in" disabled={busy || !code.trim() || !passOk} onPress={() => act(() => finishReset(email, code, password))} />
          </>
        ) : (
          <>
            {emailBox}
            <Btn kind="primary" title="Email me a code" disabled={busy || !emailOk} onPress={() => act(async () => { await startReset(email); setSent(true); })} />
          </>
        )}
        {msg ? <Txt>{msg}</Txt> : null}
        <Btn kind="ghost" title="Back to sign in" onPress={() => { setMode('in'); setSent(false); setPassword(''); }} />
      </Card>
    );

  return (
    <>
      <Txt k="mute">An account backs up your workouts and keeps them the same on every phone you sign in on. The app still works with no signal.</Txt>
      <Card>
        <Seg value={mode} onChange={setMode} options={[{ v: 'in', label: 'Sign in' }, { v: 'up', label: 'Create account' }]} />
        {emailBox}
        {passBox}
        <Btn kind="primary" title={busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'} disabled={busy || !emailOk || !passOk}
          onPress={() => act(async () => {
            if (mode === 'in') return signIn(email, password);
            if (!(await signUp(email, password))) return 'Check your email for a link to confirm your account, then sign in.';
          })} />
        {msg ? <Txt>{msg}</Txt> : null}
        {mode === 'in' && RESET_READY ? <Btn kind="ghost" small title="Forgot password?" onPress={() => setMode('reset')} /> : null}
      </Card>
      <Btn title="Continue with Google" disabled={busy} onPress={() => act(async () => { await signInWithGoogle(); })} />
    </>
  );
}

type Step = { k: 'load' } | { k: 'failed'; why: string } | { k: 'handle' } | { k: 'both'; phone: AccountSummary; account: AccountSummary } | { k: 'joining' };

const count = (s: AccountSummary) => [[s.workouts, 'workout'], [s.programs, 'program'], [s.weighins, 'weigh-in']]
  .filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ');

function AfterLogin({ userId }: { userId: string }) {
  const { db, reload, unit, setUnit } = useApp();
  const [step, setStep] = useState<Step>({ k: 'load' });
  const [handle, setHandle] = useState('');
  const { busy, msg, act } = useAction();

  const join = useCallback(async (how: 'combine' | 'account') => {
    setStep({ k: 'joining' });
    await joinAccount(db, userId, how);
    await reload();
    if (router.canGoBack()) router.back(); else router.replace('/profile');
  }, [db, reload, userId]);

  const next = useCallback(async () => {
    setStep({ k: 'load' });
    try {
      const name = await getHandle(userId);
      if (!name) { setStep({ k: 'handle' }); return; }
      await setSetting(db, 'handle', name);
      const before = await linkedUser(db);
      if (before === userId) { await join('combine'); return; } // same account signing in again
      if (before && !(await pendingChanges(db))) { await join('account'); return; } // someone else's, all safe in their account
      const [phone, account] = [await phoneSummary(db), await accountSummary()];
      if (isEmpty(phone) || isEmpty(account)) await join('combine');
      else setStep({ k: 'both', phone, account });
    } catch (e) { setStep({ k: 'failed', why: authMessage(e) }); }
  }, [db, join, userId]);
  useEffect(() => { void Promise.resolve().then(next); }, [next]);

  if (step.k === 'load') return <Txt k="mute">Signing you in…</Txt>;
  if (step.k === 'joining') return <Txt k="mute">Syncing your workouts. The first time can take a minute…</Txt>;
  if (step.k === 'failed')
    return <Card><Txt>{step.why}</Txt><Btn kind="primary" title="Try again" onPress={next} /></Card>;
  if (step.k === 'handle')
    return (
      <Card>
        <Txt k="h3">Pick your username</Txt>
        <Txt k="mute">Friends will find you by it once the feed arrives. Use 3 to 20 letters, numbers or underscores.</Txt>
        <Field value={handle} onChangeText={s => setHandle(s.toLowerCase().replace(/[^a-z0-9_]/g, ''))} placeholder="username" accessibilityLabel="Username"
          autoCapitalize="none" autoCorrect={false} maxLength={20} />
        <Txt k="label">Weights in</Txt>
        <Seg<Unit> value={unit} onChange={setUnit} options={[{ v: 'lb', label: 'lb' }, { v: 'kg', label: 'kg' }]} />
        <Btn kind="primary" title="Continue" disabled={busy || !HANDLE.test(handle)} onPress={() => act(async () => {
          if (!(await claimHandle(userId, handle))) return 'Someone already has that username. Try another.';
          await next();
        })} />
        {msg ? <Txt>{msg}</Txt> : null}
      </Card>
    );
  return (
    <Card>
      <Txt k="h3">Which workouts do you want to keep?</Txt>
      <Txt k="mute">Your account has {count(step.account)}. This phone has {count(step.phone)}.</Txt>
      <Btn kind="primary" title="Use my account’s" onPress={() => join('account')} />
      <Txt k="small">Replaces what’s on this phone. Pick this if both came from the same backup.</Txt>
      <Btn title="Combine both" onPress={() => join('combine')} />
      <Txt k="small">Keeps everything from both. Workouts saved in both places would show twice.</Txt>
    </Card>
  );
}
