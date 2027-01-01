import { useState } from 'react';
import { useApp, useData } from '@/lib/store';
import { eraseData, linkedUser } from '@/lib/sync';
import { Btn, ConfirmBtn, Sheet, Txt } from './ui';

/** Erase all training data but keep the account and settings. */
export function EraseSheet({ open, onClose, onDone, onExport }: { open: boolean; onClose: () => void; onDone: (msg: string) => void; onExport: () => void }) {
  const { db, reload } = useApp();
  const signedIn = !!useData(linkedUser, [open]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const close = () => { if (!busy) { setMsg(''); onClose(); } };

  const erase = async () => {
    setBusy(true); setMsg('');
    try {
      if (await eraseData(db)) { await reload(); onDone('Everything was erased.'); onClose(); }
      else setMsg('Nothing was erased: your account couldn’t be reached. Check your connection and that you’re signed in, then try again.');
    } catch (e) { console.log('Erase stopped:', e); setMsg('Something went wrong. Try again.'); }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={close} title="Erase all data">
      <Txt>{`Removes every program, workout, weigh-in, custom exercise, machine, exercise note and plate setup ${signedIn ? 'from your account and all your phones' : 'from this phone'}.`}</Txt>
      <Txt k="mute">{`${signedIn ? 'You stay signed in and keep your username, units and theme.' : 'You keep your units and theme.'} This can’t be undone, so export a backup first if you might want it back.`}</Txt>
      <Btn title="Export a backup" disabled={busy} onPress={onExport} />
      {busy ? <Btn kind="danger" title="Erasing…" disabled onPress={() => {}} /> : <ConfirmBtn title="Erase everything" confirm="Tap again to erase, for good" onPress={erase} />}
      {msg ? <Txt>{msg}</Txt> : null}
    </Sheet>
  );
}
