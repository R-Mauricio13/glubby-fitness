import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AccountCard } from '@/components/AccountCard';
import { EraseSheet } from '@/components/EraseSheet';
import { ExcelSheet } from '@/components/ExcelSheet';
import { ImportSheet, type PickedBackup } from '@/components/ImportSheet';
import { RemindersCard } from '@/components/RemindersCard';
import { Btn, Card, Row, Screen, Sheet, Toggle, Txt } from '@/components/ui';
import { UnitSettings } from '@/components/UnitSettings';
import { describeBackup, exportBackup } from '@/lib/backup';
import { getSetting, setSetting } from '@/db/repo';
import { shareFile, today } from '@/lib/shareFile';
import { useApp, useData } from '@/lib/store';
import { THEMES } from '@/theme/themes';

// The web app (iPhones) can't schedule notifications or vibrate.
const web = Platform.OS === 'web';

export default function Profile() {
  const { db, bump, themeId, setTheme, theme: t } = useApp();
  const [msg, setMsg] = useState('');
  const [theming, setTheming] = useState(false);
  const [excel, setExcel] = useState(false);
  const [picked, setPicked] = useState<PickedBackup | null>(null);
  const [importing, setImporting] = useState(false);
  const [erasing, setErasing] = useState(false);
  const restSound = useData(d => getSetting(d, 'restSound', true));

  const importFile = async () => {
    setMsg('');
    try {
      // Android: read the picked file itself. Expo Go can't read the picker's own cache copy (expo/expo#54988).
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: Platform.OS !== 'android' });
      if (r.canceled) return;
      // In a browser the picker hands over the file itself; expo-file-system can't read it there.
      const a = r.assets[0];
      const text = a.file ? await a.file.text() : await new File(a.uri).text();
      let json: unknown;
      try { json = JSON.parse(text); } catch { setMsg('That file isn’t a Glubby Fitness or RJ Program backup.'); return; }
      const info = await describeBackup(db, json);
      if (!info) { setMsg('That file isn’t a Glubby Fitness or RJ Program backup.'); return; }
      setPicked({ info, json }); setImporting(true);
    } catch (e) { console.log('Import file:', e); setMsg(`Your phone couldn’t open that file. ${e instanceof Error ? e.message : ''}`); }
  };

  const exportFile = async () =>
    setMsg(await shareFile(`glubby-fitness-backup-${today()}.json`, await exportBackup(db), 'application/json', 'Save your Glubby Fitness backup'));

  return (
    <Screen>
      <Txt k="h1">Profile</Txt>
      <AccountCard />

      <Card>
        <Txt k="h3">Units</Txt>
        <UnitSettings />
        <Txt k="small">Everything you logged shows in these units, friends’ workouts too; switching back shows what you typed. An exercise can have its own unit: tap lb or kg on its page in a workout.</Txt>
      </Card>
      {web ? null : <RemindersCard />}
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt k="h3">Rest timer sound</Txt>
            <Txt k="small">{web ? 'Plays when your rest is over, while the app is open.' : 'It always vibrates when your rest is over.'}</Txt>
          </View>
          <Toggle value={restSound ?? true} onChange={async v => { await setSetting(db, 'restSound', v); bump(); }} />
        </Row>
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt k="h3">Color theme</Txt>
          <Btn small title={THEMES[themeId]?.name ?? 'Choose'} onPress={() => setTheming(true)} />
        </Row>
      </Card>

      <Card>
        <Txt k="h3">Your data</Txt>
        <Txt k="mute">Import a Glubby Fitness backup, or one from the original RJ Program app to bring over your program, workouts, weigh-ins, notes and plate setups.</Txt>
        <Btn kind="primary" title="Import a backup" onPress={importFile} />
        <Btn title="Export a backup" onPress={exportFile} />
        <Btn title="Export to Excel" onPress={() => setExcel(true)} />
        <Btn kind="danger" title="Erase all data" onPress={() => setErasing(true)} />
        {msg ? <Txt style={{ color: t.acc }}>{msg}</Txt> : null}
      </Card>
      <ImportSheet picked={picked} open={importing} onClose={() => setImporting(false)} onDone={setMsg} />
      <EraseSheet open={erasing} onClose={() => setErasing(false)} onDone={setMsg} onExport={exportFile} />
      <ExcelSheet open={excel} onClose={() => setExcel(false)} />
      <Sheet open={theming} onClose={() => setTheming(false)} title="Color theme">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Object.entries(THEMES).map(([id, th]) => (
            <Pressable key={id} onPress={() => setTheme(id)} accessibilityRole="button" aria-selected={id === themeId}
              style={{ flexBasis: '45%', flexGrow: 1, borderRadius: 14, borderWidth: 2, borderColor: id === themeId ? th.acc : th.line, backgroundColor: th.bg, padding: 10, gap: 8 }}>
              <View style={{ backgroundColor: th.s1, borderRadius: 8, borderWidth: 1, borderColor: th.line, padding: 8, gap: 5 }}>
                <View style={{ height: 6, width: '60%', borderRadius: 3, backgroundColor: th.ink }} />
                <View style={{ height: 6, width: '38%', borderRadius: 3, backgroundColor: th.mute }} />
                <Row gap={5}>{[th.acc, th.up, th.down].map(c => <View key={c} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c }} />)}</Row>
              </View>
              <Txt style={{ color: th.ink, fontSize: 14 }}>{th.name}{id === themeId ? '  ✓' : ''}</Txt>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
