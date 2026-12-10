import { Card, Screen, Txt } from '@/components/ui';
import { listFinishedSessions } from '@/db/repo';
import { useData } from '@/lib/store';
import { fmtDate } from '@/lib/util';

/** Phase 2 brings follows and friends' posts. Until then the feed shows your own finished workouts. */
export default function Feed() {
  const sessions = useData(d => listFinishedSessions(d, 30));
  return (
    <Screen>
      <Txt k="h1">Feed</Txt>
      <Card><Txt k="mute">Following friends and their workouts arrive in phase 2. For now, here are your own finished workouts.</Txt></Card>
      {sessions?.map(s => (
        <Card key={s.id}>
          <Txt k="h3">{s.name}{s.week ? ` · week ${s.week}` : ''}</Txt>
          <Txt k="small">{fmtDate(s.finished_at ?? s.started_at, { weekday: 'short', month: 'short', day: 'numeric' })}{s.share ? '' : ' · not shared'}</Txt>
          {s.caption ? <Txt>{s.caption}</Txt> : null}
        </Card>
      ))}
    </Screen>
  );
}
