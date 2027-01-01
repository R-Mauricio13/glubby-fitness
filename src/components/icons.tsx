import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: ColorValue; size?: number };
const S = ({ size = 24, color, children }: P & { children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </Svg>
);

export const IconHome = (p: P) => <S {...p}><Path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z" /></S>;
export const IconFeed = (p: P) => <S {...p}><Rect x="4" y="4" width="16" height="6" rx="2" /><Rect x="4" y="14" width="16" height="6" rx="2" /></S>;
export const IconTrain = (p: P) => <S {...p}><Path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" /></S>;
export const IconProgress = (p: P) => <S {...p}><Path d="M4 19h16M5 15l4-4 3 3 7-7" /></S>;
export const IconProfile = (p: P) => <S {...p}><Circle cx="12" cy="8" r="4" /><Path d="M4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5" /></S>;
export const IconNote = (p: P) => <S {...p}><Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><Path d="M14 3v5h5M9 13h6M9 17h4" /></S>;
export const IconSwap = (p: P) => <S {...p}><Path d="M7 7h12l-3-3M17 17H5l3 3" /></S>;
export const IconClose = (p: P) => <S {...p}><Path d="M6 6l12 12M18 6L6 18" /></S>;
export const IconBack = (p: P) => <S {...p}><Path d="M20 12H4M11 5l-7 7 7 7" /></S>;
export const IconPlus = (p: P) => <S {...p}><Path d="M12 5v14M5 12h14" /></S>;
export const IconDrag = (p: P) => <S {...p}><Path d="M5 9h14M5 15h14" /></S>;
export const IconUp = (p: P) => <S {...p}><Path d="M6 15l6-6 6 6" /></S>;
export const IconDown = (p: P) => <S {...p}><Path d="M6 9l6 6 6-6" /></S>;
export const IconNext = (p: P) => <S {...p}><Path d="M9 6l6 6-6 6" /></S>;

export const IconComment = (p: P) => <S {...p}><Path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z" /></S>;
export const IconBell = (p: P) => <S {...p}><Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" /></S>;
export const IconMore = (p: P) => <S {...p}><Path strokeWidth={2.6} d="M5 12h.01M12 12h.01M19 12h.01" /></S>;
export const IconHeart = ({ color, fill }: { color: string; fill?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill={fill ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinejoin="round">
    <Path d="M12 20.2s-7.8-4.6-7.8-10.3A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.8 2.7c0 5.7-7.8 10.3-7.8 10.3Z" />
  </Svg>
);
