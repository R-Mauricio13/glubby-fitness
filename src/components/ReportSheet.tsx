import { useState } from 'react';
import { social, socialMessage } from '@/lib/social';
import { Btn, Sheet, Txt } from './ui';

export type Reported = { kind: 'comment' | 'post' | 'profile' | 'program'; person_id: string; /** The program's id for a program. */ post_id?: string; comment_id?: string };
const WHAT = { comment: 'comment', post: 'post', profile: 'photo or bio', program: 'program' };
const REASONS = ['Spam', 'Harassment or hate', 'Nudity or sexual content', 'Something else'];

/** Report a comment, a post, a program, or someone's photo and bio. You stop seeing it at once; the admin decides about everyone else. */
export function ReportSheet({ what, open, onClose, onDone }: { what: Reported | null; open: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const send = async (reason: string) => {
    setBusy(true); setMsg('');
    try {
      await social('report', { kind: what!.kind, person_id: what!.person_id, post_id: what!.post_id ?? null, comment_id: what!.comment_id ?? null, reason });
      onClose(); onDone();
    } catch (e) { setMsg(`Not sent. ${socialMessage(e)}`); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title={`Report this ${what ? WHAT[what.kind] : ''}`}>
      <Txt k="mute">You won’t see it any more, and it gets reviewed. They aren’t told who reported it.</Txt>
      {REASONS.map(r => <Btn key={r} title={r} disabled={busy} onPress={() => send(r)} />)}
      {msg ? <Txt>{msg}</Txt> : null}
    </Sheet>
  );
}
