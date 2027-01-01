import { useState } from 'react';
import { importRJBackup, restoreBackup, type BackupInfo } from '@/lib/backup';
import { useApp, useData } from '@/lib/store';
import { linkedUser } from '@/lib/sync';
import { Btn, Sheet, Txt } from './ui';

export type PickedBackup = { info: BackupInfo; json: unknown };
const n = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** Shows what's in a chosen backup before anything changes, then imports it. */
export function ImportSheet({ picked, open, onClose, onDone }: { picked: PickedBackup | null; open: boolean; onClose: () => void; onDone: (msg: string) => void }) {
  const { db, reload, setBodyUnit, setLiftUnit } = useApp();
  const signedIn = !!useData(linkedUser, [open]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const close = () => { if (!busy) { setMsg(''); onClose(); } };

  const run = async () => {
    if (!picked) return;
    setBusy(true); setMsg('');
    try {
      let done = 'Backup restored.';
      if (picked.info.kind === 'rj') {
        const old = picked.json as Parameters<typeof importRJBackup>[1];
        const c = await importRJBackup(db, old);
        if (c.firstTime && old.unit) { setBodyUnit(old.unit); setLiftUnit(old.unit); }
        else await reload();
        done = c.workouts || c.weighins ? `Imported ${n(c.workouts, 'workout')} and ${n(c.weighins, 'weigh-in')}.` : 'Nothing new to import.';
      } else {
        await restoreBackup(db, picked.json as Parameters<typeof restoreBackup>[1]);
        await reload();
      }
      onDone(done);
      onClose();
    } catch (e) {
      console.log('Import stopped:', e);
      setMsg(`The import stopped and nothing was changed. ${e instanceof Error ? e.message : ''}`);
    }
    setBusy(false);
  };

  const i = picked?.info;
  const anyNew = !!i && (i.newWorkouts > 0 || i.newWeighins > 0);
  const anyHere = !!i && (i.newWorkouts < i.workouts || i.newWeighins < i.weighins);
  return (
    <Sheet open={open} onClose={close} title={i?.kind === 'rj' ? 'Import RJ Program' : 'Restore this backup?'}>
      {i?.kind === 'rj' ? (
        <>
          <Txt>{`This file has ${n(i.workouts, 'workout')} and ${n(i.weighins, 'weigh-in')}.`}</Txt>
          <Txt k="mute">
            {!anyHere ? 'They’re added to what you already have, with the program, exercise notes and plate setups.'
              : anyNew ? `${n(i.newWorkouts, 'workout')} and ${n(i.newWeighins, 'weigh-in')} are new. The rest is already here and won’t be added twice.`
              : 'All of it is already here and won’t be added twice.'}
          </Txt>
        </>
      ) : i ? (
        <>
          <Txt>{`This file has ${n(i.programs, 'program')}, ${n(i.workouts, 'workout')} and ${n(i.weighins, 'weigh-in')}.`}</Txt>
          <Txt k="mute">{`It replaces everything ${signedIn ? 'in your account, on all your phones' : 'on this phone'}. Anything that isn’t in the file is removed.`}</Txt>
        </>
      ) : null}
      <Btn kind="primary" title={busy ? 'Importing…' : i?.kind === 'rj' ? 'Import' : 'Replace everything'} disabled={busy} onPress={run} />
      <Btn kind="ghost" title="Cancel" disabled={busy} onPress={close} />
      {msg ? <Txt>{msg}</Txt> : null}
    </Sheet>
  );
}
