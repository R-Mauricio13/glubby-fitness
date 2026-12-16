import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Btn, Card, ConfirmBtn, Field, Screen, Seg, Txt } from '@/components/ui';
import { setSetting } from '@/db/repo';
import { authMessage, claimHandle, getHandle, HANDLE, signIn, signInWithGoogle, signUp, startReset, useSession } from '@/lib/auth';
import { useApp, useData } from '@/lib/store';
import { accountSummary, agree, isEmpty, joinAccount, linkedUser, phoneSummary, summaryText, unsent, type AccountSummary } from '@/lib/sync';
import type { Unit } from '@/lib/util';

/**
 * Sign in or create an account (`?mode=up` opens on Create account). Then, if needed: choose a handle and units, and say
 * what to do when both the phone and the account have data. What's on the phone comes along into a new account.
 * Leaving halfway is fine: it picks up at the right step next time.
 */
export default function Account() {
  const session = useSession();
  return (
    <Screen>{session === undefined ? null : session ? <AfterLogin key={session.user.id} userId={session.user.id} /> : <Login />}</Screen>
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
  const start = useLocalSearchParams<{ mode?: string }>().mode;
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>(start === 'up' ? 'up' : 'in');
  const phone = useData(phoneSummary);
  const has = !!phone && !isEmpty(phone);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        <Txt k="mute">
          {sent ? `If ${email.trim()} has an account, a link is on its way. Open it on this phone to set a new password.` : 'We’ll email you a link to set a new one.'}
        </Txt>
        {emailBox}
        <Btn kind={sent ? 'plain' : 'primary'} title={sent ? 'Send it again' : 'Email me a link'} disabled={busy || !emailOk}
          onPress={() => act(async () => { await startReset(email); setSent(true); })} />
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
        {has ? <Txt k="small">{mode === 'up' ? `Your ${summaryText(phone)} on this phone ${agree(phone, 'goes', 'go')} into your new account.`
          : 'If your account already has workouts, you’ll choose what to keep next.'}</Txt> : null}
        <Btn kind="primary" title={busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'} disabled={busy || !emailOk || !passOk}
          onPress={() => act(async () => {
            if (mode === 'in') return signIn(email, password);
            if (!(await signUp(email, password))) return 'Check your email for a link to confirm your account, then sign in.';
          })} />
        {msg ? <Txt>{msg}</Txt> : null}
        {mode === 'in' ? <Btn kind="ghost" small title="Forgot password?" onPress={() => setMode('reset')} /> : null}
      </Card>
      <Btn title="Continue with Google" disabled={busy} onPress={() => act(async () => { await signInWithGoogle(); })} />
    </>
  );
}

type Step = { k: 'load' } | { k: 'failed'; why: string } | { k: 'handle' } | { k: 'both'; phone: AccountSummary; account: AccountSummary }
  | { k: 'joining'; phone: AccountSummary | null } | { k: 'done'; brought: AccountSummary; synced: boolean };

const leave = () => { if (router.canGoBack()) router.back(); else router.replace('/profile'); };

function AfterLogin({ userId }: { userId: string }) {
  const { db, reload, unit, setUnit } = useApp();
  const [step, setStep] = useState<Step>({ k: 'load' });
  const phone = useData(phoneSummary);
  const [handle, setHandle] = useState('');
  const { busy, msg, act } = useAction();

  /** `brought`: what this phone adds to the account, shown once it's done (null: nothing worth saying, just go back). */
  const join = useCallback(async (how: 'combine' | 'account', brought: AccountSummary | null) => {
    setStep({ k: 'joining', phone: brought });
    const synced = await joinAccount(db, userId, how);
    await reload();
    if (brought || !synced) setStep({ k: 'done', brought: brought ?? { programs: 0, workouts: 0, weighins: 0 }, synced });
    else leave();
  }, [db, reload, userId]);

  const next = useCallback(async () => {
    setStep({ k: 'load' });
    try {
      const name = await getHandle(userId);
      if (!name) { setStep({ k: 'handle' }); return; }
      await setSetting(db, 'handle', name);
      const before = await linkedUser(db);
      if (before === userId) { await join('combine', null); return; } // same account signing in again
      if (before && !(await unsent(db))) { await join('account', null); return; } // someone else's, all safe in their account
      // From here on, what's on the phone isn't in any account yet.
      const [phone, account] = [await phoneSummary(db), await accountSummary()];
      if (isEmpty(phone)) await join('combine', null);
      else if (isEmpty(account)) await join('combine', phone);
      else setStep({ k: 'both', phone, account });
    } catch (e) { setStep({ k: 'failed', why: authMessage(e) }); }
  }, [db, join, userId]);
  useEffect(() => { void Promise.resolve().then(next); }, [next]);

  if (step.k === 'load') return <Txt k="mute">Signing you in…</Txt>;
  if (step.k === 'joining')
    return <Txt k="mute">{step.phone ? `Backing up your ${summaryText(step.phone)}…` : 'Syncing your workouts. The first time can take a minute…'}</Txt>;
  if (step.k === 'done') {
    const what = isEmpty(step.brought) ? 'Your workouts' : `Your ${summaryText(step.brought)}`;
    return (
      <Card>
        <Txt k="h3">{step.synced ? 'You’re all set' : 'Signed in'}</Txt>
        <Txt k="mute">{step.synced
          ? `${what} ${isEmpty(step.brought) ? 'are' : agree(step.brought, 'is now', 'are now')} backed up to your account. Sign in on another phone and ${agree(step.brought, 'it’s', 'they’re')} there too.`
          : `${what} ${agree(step.brought, 'is safe on this phone and uploads', 'are safe on this phone and upload')} as soon as you have a connection.`}</Txt>
        <Btn kind="primary" title="Done" onPress={leave} />
      </Card>
    );
  }
  if (step.k === 'failed')
    return <Card><Txt>{step.why}</Txt><Btn kind="primary" title="Try again" onPress={next} /></Card>;
  if (step.k === 'handle')
    return (
      <Card>
        <Txt k="h3">Pick your username</Txt>
        <Txt k="mute">Friends find you by it. Use 3 to 20 letters, numbers or underscores.</Txt>
        {phone && !isEmpty(phone) ? <Txt k="small">{`Your ${summaryText(phone)} on this phone ${agree(phone, 'comes', 'come')} with you.`}</Txt> : null}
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
      <Txt k="h3">Your account and this phone both have workouts</Txt>
      <Txt k="mute">{`Your account has ${summaryText(step.account)}. This phone has ${summaryText(step.phone)}, not backed up yet.`}</Txt>
      <Btn kind="primary" title="Keep both" onPress={() => join('combine', step.phone)} />
      <Txt k="small">Adds this phone’s to your account. If both came from the same backup, those workouts show twice.</Txt>
      <ConfirmBtn title="Use only my account’s" confirm="Tap again to delete what’s on this phone" onPress={() => join('account', null)} />
      <Txt k="small">{`Deletes the ${summaryText(step.phone)} on this phone. Pick this if ${agree(step.phone, 'it’s', 'they’re')} already in your account, from the same backup.`}</Txt>
    </Card>
  );
}
