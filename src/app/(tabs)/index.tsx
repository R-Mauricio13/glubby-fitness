import { EditHomeLink, FriendsCard, MoversCard, NextSessionCard, QuickWeighCard, StreakCard, WeighTrendCard } from '@/components/HomeCards';
import { InstallCard } from '@/components/InstallCard';
import { Row, Screen, Txt } from '@/components/ui';
import { UpdateCard } from '@/components/UpdateCard';
import { useApp, type HomeCardId } from '@/lib/store';

const CARDS: Record<HomeCardId, () => React.ReactNode> = {
  'weigh-trend': WeighTrendCard,
  'quick-weigh': QuickWeighCard,
  next: NextSessionCard,
  streak: StreakCard,
  movers: MoversCard,
  friends: FriendsCard,
};

export default function Home() {
  const { home } = useApp();
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt k="h1">Glubby Fitness</Txt>
        <EditHomeLink />
      </Row>
      <UpdateCard />
      <InstallCard />
      {home.filter(c => c.on).map(c => {
        const C = CARDS[c.id];
        return <C key={c.id} />;
      })}
    </Screen>
  );
}
