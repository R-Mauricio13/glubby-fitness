import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { getSetting, setSetting } from '@/db/repo';
import { appVersion, checksForUpdates, isNewer, latestRelease, type Release } from '@/lib/appUpdate';
import { useApp, useData } from '@/lib/store';
import { Btn, Card, Row, Txt } from './ui';

/**
 * Android APK only: when a newer release is on GitHub, say so on Home with a download link. Checked once each time the
 * app starts. "Later" hides that version; the next one shows again.
 */
export function UpdateCard() {
  const { db, bump } = useApp();
  const [release, setRelease] = useState<Release | null>(null);
  const skipped = useData(d => getSetting<string | null>(d, 'updateSkipped', null));
  useEffect(() => {
    if (!checksForUpdates) return;
    let live = true;
    latestRelease().then(r => { if (live && r && isNewer(r.version, appVersion)) setRelease(r); });
    return () => { live = false; };
  }, []);
  if (!release || skipped === undefined || skipped === release.version) return null;
  return (
    <Card>
      <Txt k="h3">{`Version ${release.version} is out`}</Txt>
      <Txt k="mute">{`You have ${appVersion}. Download the new APK and open it to install it over this one: your workouts stay.`}</Txt>
      <Row style={{ gap: 8 }}>
        <Btn small kind="primary" title="Download" onPress={() => Linking.openURL(release.url)} />
        <Btn small kind="ghost" title="Later" onPress={async () => { await setSetting(db, 'updateSkipped', release.version); bump(); }} />
      </Row>
    </Card>
  );
}
