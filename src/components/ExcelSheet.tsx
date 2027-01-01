import { useState } from 'react';
import { listPrograms } from '@/db/repo';
import { exportExcel } from '@/lib/excel';
import { shareFile, today } from '@/lib/shareFile';
import { useApp, useData } from '@/lib/store';
import { Btn, Chip, Row, Sheet, Txt } from './ui';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Profile: choose the program and block to export. Starts on the active program's current block. */
export function ExcelSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Export to Excel"><Body /></Sheet>;
}

function Body() {
  const { db, bodyUnit, liftUnit } = useApp();
  const programs = useData(listPrograms); // active first
  const [programId, setProgramId] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!programs) return null;
  const program = programs.find(p => p.id === programId) ?? programs[0];
  const block = picked ?? program?.block ?? 1;

  const run = async () => {
    setBusy(true); setMsg('');
    try {
      const x = await exportExcel(db, program?.id ?? null, block, { lift: liftUnit, body: bodyUnit });
      setMsg(x ? await shareFile(`${x.file}-${today()}.xlsx`, x.bytes, XLSX, 'Save your Excel file') : 'Nothing to export yet. Build a program or log a workout first.');
    } catch { setMsg('The Excel file couldn’t be made. Try again.'); }
    setBusy(false);
  };

  return (
    <>
      <Txt k="mute">
        {program ? 'A tab for each day of your program, filled in with what you logged. Weeks you haven’t trained yet are blank, so you can also print it. ' : ''}
        Quick workouts and weigh-ins get their own tabs. Opens in Excel, Google Sheets or Numbers.
      </Txt>
      {programs.length > 1 ? (
        <>
          <Txt k="label">Program</Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {programs.map(p => <Chip key={p.id} title={p.name} on={p.id === program.id} onPress={() => { setProgramId(p.id); setPicked(null); }} />)}
          </Row>
        </>
      ) : null}
      {program && program.block > 1 ? (
        <>
          <Txt k="label">Block</Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {Array.from({ length: program.block }, (_, i) => <Chip key={i} title={`Block ${i + 1}`} on={i + 1 === block} onPress={() => setPicked(i + 1)} />)}
          </Row>
        </>
      ) : null}
      <Btn kind="primary" title={busy ? 'Making the file…' : 'Export'} onPress={run} disabled={busy} />
      {msg ? <Txt k="mute">{msg}</Txt> : null}
    </>
  );
}
