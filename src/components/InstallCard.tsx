import { Platform } from 'react-native';
import { getSetting, setSetting } from '@/db/repo';
import { useApp, useData } from '@/lib/store';
import { Btn, Card, Txt } from './ui';

// iPhone or iPad in Safari's own tab (not opened from the Home Screen). iPads report themselves as Macs with touch.
const safariTab = Platform.OS === 'web' && typeof navigator !== 'undefined'
  && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
  && !(navigator as Navigator & { standalone?: boolean }).standalone;

/**
 * Web app on an iPhone, in a Safari tab: ask to add it to the Home Screen. Safari can clear what a site saved when it
 * isn't visited for a week or so; an app on the Home Screen keeps it, and opens full screen.
 */
export function InstallCard() {
  const { db, bump } = useApp();
  const hidden = useData(d => getSetting(d, 'installHintHidden', false));
  if (!safariTab || hidden !== false) return null;
  return (
    <Card>
      <Txt k="h3">Add Glubby Fitness to your Home Screen</Txt>
      <Txt k="mute">Tap Share at the bottom of Safari, then Add to Home Screen. It then opens full screen, and Safari won’t clear your workouts if you’re away for a while.</Txt>
      <Txt k="small">Signed in, your workouts are also backed up to your account.</Txt>
      <Btn small title="Got it" onPress={async () => { await setSetting(db, 'installHintHidden', true); bump(); }} />
    </Card>
  );
}
