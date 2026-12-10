import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { RemindersCard } from '@/components/RemindersCard';
import { Btn, Card, Row, Screen, Seg, Sheet, Toggle, Txt } from '@/components/ui';
import { exportBackup, importRJBackup, isRJBackup, restoreBackup } from '@/lib/backup';
import { getSetting, setSetting } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { THEMES } from '@/theme/themes';

export default function Profile() {
  const { db, bump, unit, setUnit, themeId, setTheme, theme: t } = useApp();
  const [msg, setMsg] = useState('');
  const [theming, setTheming] = useState(false);
  const restSound = useData(d => getSetting(d, 'restSound', true));

  const pickJson = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (r.canceled) return null;
    try { return JSON.parse(await new File(r.assets[0].uri).text()); } catch { setMsg('That file isn’t a backup.'); return null; }
  };

  const importFile = async () => {
    const o = await pickJson();
    if (!o) return;
    if (isRJBackup(o)) {
      const c = await importRJBackup(db, o);
      if (o.unit) setUnit(o.unit);
      setMsg(`Imported RJ Program: ${c.sessions} workouts and ${c.weighins} weigh-ins.`);
    } else if (o?.format === 'glubby-backup') {
      await restoreBackup(db, o);
      setMsg('Backup restored.');
    } else { setMsg('That file isn’t a Glubby Fitness or RJ Program backup.'); return; }
    bump();
  };

  const exportFile = async () => {
    const f = new File(Paths.cache, `glubby-fitness-backup-${new Date().toISOString().slice(0, 10)}.json`);
    if (f.exists) f.delete();
    f.create();
    await f.write(await exportBackup(db));
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: 'Save your Glubby Fitness backup' });
    else setMsg(`Saved to ${f.uri}`);
  };

  return (
    <Screen>
      <Txt k="h1">Profile</Txt>
      <Card>
        <Txt k="h3">Account</Txt>
        <Txt k="mute">Sign-in with Google or email arrives in the next update. Everything you log now stays on this phone and will sync once you sign in.</Txt>
      </Card>

      <Card>
        <Txt k="h3">Units</Txt>
        <Seg value={unit} onChange={setUnit} options={[{ v: 'lb', label: 'lb' }, { v: 'kg', label: 'kg' }]} />
        <Txt k="small">Plates and rounding follow your unit. Changing it doesn’t convert numbers already logged.</Txt>
      </Card>
      <RemindersCard />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Txt k="h3">Rest timer sound</Txt>
            <Txt k="small">It always vibrates when your rest is over.</Txt>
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
        <Txt k="mute">Import a backup from the original RJ Program app to bring over your program, workouts, weigh-ins, notes and plate setups.</Txt>
        <Btn kind="primary" title="Import a backup" onPress={importFile} />
        <Btn title="Export a backup" onPress={exportFile} />
        {msg ? <Txt style={{ color: t.acc }}>{msg}</Txt> : null}
      </Card>
      <Sheet open={theming} onClose={() => setTheming(false)} title="Color theme">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Object.entries(THEMES).map(([id, th]) => (
            <Pressable key={id} onPress={() => setTheme(id)} accessibilityRole="button" accessibilityState={{ selected: id === themeId }}
              style={{ width: '47%', borderRadius: 14, borderWidth: 2, borderColor: id === themeId ? th.acc : th.line, backgroundColor: th.bg, padding: 10, gap: 8 }}>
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
