import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { social, socialMessage, useSocial, type Person, type Post } from '@/lib/social';
import { useTheme } from '@/lib/store';
import { ago } from '@/lib/util';
import { IconMore } from './icons';
import { Avatar, openPerson } from './Post';
import { ReportSheet, type Reported } from './ReportSheet';
import { Btn, Card, ConfirmBtn, Field, Row, Rows, Sheet, Txt } from './ui';

type Comment = { id: string; body: string; at: number; by: Person };
const MAX = 500;

/** The comments on a post, newest first, with a box to add one. */
export function Comments({ me, post: p, version, onChanged }: { me: string; post: Post; version: number; onChanged: () => void }) {
  const t = useTheme();
  const { data, msg, refresh } = useSocial<Comment[]>(me, 'comments_on', { post_owner: p.user_id, post_id: p.id }, version);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [picked, setPicked] = useState<Comment | null>(null);
  const [open, setOpen] = useState(false);
  const [report, setReport] = useState<Reported | null>(null);
  const [reporting, setReporting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const reload = async () => { await refresh(); setNow(Date.now()); onChanged(); };
  const act = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setProblem('');
    let done = true;
    try { await social(fn, args); } catch (e) { done = false; setProblem(socialMessage(e)); }
    if (done) await reload();
    setBusy(false);
    return done;
  };
  const send = async () => { if (await act('add_comment', { post_owner: p.user_id, post_id: p.id, body: text.trim() })) setText(''); };

  if (p.comments_off)
    return <Txt k="mute">{p.user_id === me ? 'Comments are off for this workout. Turn them on again under Edit.' : 'Comments are off for this workout.'}</Txt>;
  return (
    <Card>
      <Txt k="h3">Comments{data?.length ? ` · ${data.length}` : ''}</Txt>
      <Row style={{ alignItems: 'flex-end' }}>
        <Field value={text} onChangeText={setText} placeholder="Add a comment" accessibilityLabel="Add a comment" multiline maxLength={MAX}
          style={{ flex: 1, maxHeight: 130, paddingVertical: 12 }} />
        <Btn small kind="primary" title="Send" disabled={busy || !text.trim()} onPress={send} style={{ minHeight: 48 }} />
      </Row>
      {problem || msg ? <Txt k="mute">{problem || msg}</Txt> : null}
      {data?.length ? (
        <View style={{ marginBottom: -8 }}>
          <Rows top>{data.map(c => (
            <Row key={c.id} gap={10} style={{ alignItems: 'flex-start', paddingVertical: 12 }}>
              <Pressable onPress={() => openPerson(c.by.id, c.by.handle)} accessibilityRole="button" accessibilityLabel={`@${c.by.handle}’s profile`}>
                <Avatar handle={c.by.handle} photo={c.by.avatar} size={32} />
              </Pressable>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt k="small" numberOfLines={1}><Txt style={{ fontSize: 14, fontWeight: '600' }}>@{c.by.handle}</Txt>  {ago(c.at, now)}</Txt>
                <Txt style={{ fontSize: 15 }}>{c.body}</Txt>
              </View>
              <Pressable onPress={() => { setPicked(c); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`Options for @${c.by.handle}’s comment`}
                style={{ width: 40, height: 40, marginTop: -6, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}>
                <IconMore color={t.mute} size={20} />
              </Pressable>
            </Row>
          ))}</Rows>
        </View>
      ) : data ? <Txt k="mute">No comments yet.</Txt> : msg ? null : <Txt k="mute">Loading…</Txt>}

      <Sheet open={open} onClose={() => setOpen(false)} title={picked ? `@${picked.by.handle}’s comment` : ''}>
        {picked ? (
          <>
            <Txt k="mute" numberOfLines={3}>{picked.body}</Txt>
            {picked.by.id === me || p.user_id === me ? (
              <ConfirmBtn key={picked.id} title="Delete comment" confirm="Tap again to delete it" onPress={() => { setOpen(false); void act('delete_comment', { comment_id: picked.id }); }} />
            ) : null}
            {picked.by.id !== me ? (
              <Btn title="Report comment" onPress={() => { setOpen(false); setReport({ kind: 'comment', person_id: picked.by.id, comment_id: picked.id }); setReporting(true); }} />
            ) : null}
          </>
        ) : null}
      </Sheet>
      <ReportSheet what={report} open={reporting} onClose={() => setReporting(false)} onDone={reload} />
    </Card>
  );
}
