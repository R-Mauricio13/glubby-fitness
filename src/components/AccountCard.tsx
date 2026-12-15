import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { getSetting, setSetting } from '@/db/repo';
import { authMessage, getHandle, useSession } from '@/lib/auth';
import { useApp, useData } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { deleteAccount, leaveAccount, linkedUser, syncNow, unsent, useSyncStatus } from '@/lib/sync';
import { fmtDate, fmtTime, startOfDay } from '@/lib/util';
import { PasswordForm } from './PasswordForm';
import { ProfileHead } from './ProfileHead';
import { PublicProfileCard } from './PublicProfileCard';
import { Btn, Card, ConfirmBtn, Sheet, Txt } from './ui';

/** Profile: sign in, or who's signed in and whether everything is synced. */
export function AccountCard() {
  const { db, reload, bump } = useApp();
  const session = useSession();
  const sync = useSyncStatus();
  const data = useData(async d => ({ linked: await linkedUser(d), handle: await getSetting<string | null>(d, 'handle', null), waiting: await unsent(d) }), [sync, session?.user.id]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [stuck, setStuck] = useState(false); // signing out would lose changes
  const [changing, setChanging] = useState(false); // the password
  const [today, setToday] = useState(0);
  useEffect(() => { void Promise.resolve().then(() => setToday(startOfDay(Date.now()))); }, [sync.at]);
  // Signed in but this phone never kept the username (an older sign-in): fetch it once.
  const noHandle = !!data && !data.handle && !!session && session.user.id === data.linked;
  useEffect(() => {
    if (!noHandle || !session) return;
    void getHandle(session.user.id).then(async h => { if (h) { await setSetting(db, 'handle', h); bump(); } }).catch(() => {});
  }, [noHandle, session, db, bump]);

  if (!supabase)
    return (
      <Card>
        <Txt k="h3">Account</Txt>
        <Txt k="mute">Accounts arrive in the next update. Everything you log now stays on this phone and will sync once you sign in.</Txt>
      </Card>
    );
  if (session === undefined || !data) return <Card><Txt k="h3">Account</Txt></Card>;

  if (!data.linked || !session || session.user.id !== data.linked)
    return (
      <Card>
        <Txt k="h3">Account</Txt>
        <Txt k="mute">
          {data.linked ? `You’ve been signed out${data.handle ? ` of @${data.handle}` : ''}. Sign in again to keep syncing; your workouts are still on this phone.`
            : session ? 'You’re almost done: finish setting up your account.'
            : 'Optional. Sign in to back up your workouts and keep them the same on every phone.'}
        </Txt>
        <Btn kind="primary" title={session && !data.linked ? 'Finish' : 'Sign in or create an account'} onPress={() => router.push('/account')} />
      </Card>
    );

  const waiting = data.waiting ? `${data.waiting} ${data.waiting === 1 ? 'change' : 'changes'} waiting` : '';
  const line = sync.state === 'syncing' ? 'Syncing…'
    : sync.state === 'offline' ? `No connection${waiting ? `, ${waiting}` : ''}. It syncs when you’re back online.`
    : sync.state === 'error' ? `Couldn’t sync${waiting ? `, ${waiting}` : ''}. It tries again in a minute.`
    : waiting ? `${waiting} to sync`
    : sync.at ? `Synced ${sync.at >= today ? `at ${fmtTime(sync.at)}` : fmtDate(sync.at)}` : 'Not synced yet';

  const signOut = async () => {
    setBusy(true); setMsg('');
    const done = await syncNow(db), left = await unsent(db);
    if (done && !left) { await leaveAccount(db); await reload(); setOpen(false); }
    else { setStuck(true); setMsg(`Couldn’t upload ${left || 'the last'} ${left === 1 ? 'change' : 'changes'}. Try again with a connection, or sign out anyway and lose ${left === 1 ? 'it' : 'them'}.`); }
    setBusy(false);
  };

  return (
    <>
    <Card>
      <ProfileHead me={session.user.id} handle={data.handle ?? ''}
        manage={<Btn small title="Manage" style={{ flex: 1 }} onPress={() => { setMsg(''); setStuck(false); setChanging(false); setOpen(true); }} />} />
      <Txt k="small">{line}</Txt>
      <Sheet open={open} onClose={() => setOpen(false)} title={changing ? 'Change password' : 'Account'}>
        <Txt k="mute">{session.user.email}</Txt>
        {changing ? (
          <PasswordForm user={session.user} onBack={() => setChanging(false)} onDone={() => { setChanging(false); setMsg('Password changed.'); }} />
        ) : (
          <>
            <Txt k="mute">{line}</Txt>
            <Btn kind="primary" title="Sync now" disabled={busy || sync.state === 'syncing'} onPress={() => { void syncNow(db); }} />
            <Btn title={busy ? 'One moment…' : 'Sign out'} disabled={busy} onPress={signOut} />
            <Txt k="small">Signing out uploads your workouts, then removes them from this phone. They come back when you sign in.</Txt>
            {msg ? <Txt>{msg}</Txt> : null}
            {stuck ? (
              <ConfirmBtn title="Sign out anyway" confirm="Tap again: unsynced changes are lost" onPress={async () => { await leaveAccount(db); await reload(); setOpen(false); }} />
            ) : null}
            <Btn title="Change password" disabled={busy} onPress={() => { setMsg(''); setChanging(true); }} />
            <ConfirmBtn small title="Delete account" confirm="Tap again to delete everything, for good" onPress={async () => {
              setBusy(true);
              try { await deleteAccount(db); await reload(); setOpen(false); } catch (e) { setMsg(`Account not deleted. ${authMessage(e)}`); }
              setBusy(false);
            }} />
          </>
        )}
      </Sheet>
    </Card>
    {data.handle ? <PublicProfileCard me={session.user.id} handle={data.handle} /> : null}
    </>
  );
}
