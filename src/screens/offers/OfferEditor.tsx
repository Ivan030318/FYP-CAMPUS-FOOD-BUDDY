import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { TextField } from '../../components/TextField';
import { useConfirmAction } from '../../components/ConfirmAction';
import { firestore } from '../../config/firebase';
import { areas, endOfDay, localDate, submitPromotion, type Area, type Draft, type Partner } from '../../services/promotions';
import { Choices, OfferCard, ui } from './OfferUI';

export function OfferEditor({ partner, partners, done }: {
  partner: Partner | null; partners: Partner[]; done: () => void;
}) {
  const [type, setType] = useState<'Coupon' | 'Advertisement'>('Coupon');
  const [area, setArea] = useState<Area>('All campuses');
  const [title, setTitle] = useState('');
  const [terms, setTerms] = useState('');
  const [name, setName] = useState('Campus Food Buddy');
  const [address, setAddress] = useState('');
  const [owner, setOwner] = useState('platform');
  const [date, setDate] = useState(() => localDate(Date.now() + 7 * 86400000));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const { confirm, dialog } = useConfirmAction();
  const approved = partners.filter(p => p.status === 'approved');
  const shop = partner ?? approved.find(p => p.id === owner);
  const draft: Draft = {
    area, title: title.trim(), terms: terms.trim(), endsAt: endOfDay(date.trim()),
    name: shop?.name ?? name.trim(), address: shop?.address ?? address.trim(),
    owner: shop?.id ?? 'platform', kind: type === 'Coupon' ? 'coupon' : 'ad',
  };
  const complete = !!(draft.title && draft.terms && draft.name && draft.address && Number.isFinite(draft.endsAt));
  const submit = async () => {
    setBusy(true);
    try {
      await submitPromotion(firestore, draft, !partner);
      done();
    } catch { setError('Couldn’t save this promotion. Check your access and try again.'); }
    finally { setBusy(false); }
  };
  function review() {
    if (!complete) return setError('Fill in all fields and use a valid date.');
    if (draft.endsAt <= Date.now() || draft.endsAt > Date.now() + 366 * 86400000)
      return setError('Choose a date from today through the next 365 days.');
    if (!partner && owner !== 'platform' && !shop) return setError('Select an approved restaurant.');
    setError('');
    confirm({
      title: partner ? 'Send for approval?' : 'Publish to students?',
      message: draft.title + ' · ' + draft.name + ' · ' + draft.area +
        (draft.kind === 'coupon' ? '\nOne coupon per student. Issued coupons remain valid until expiry.' : ''),
      confirmLabel: partner ? 'Submit' : 'Publish', onConfirm: () => void submit(),
    });
  }
  return <View>
    <Choices options={['Coupon', 'Advertisement'] as const} selected={type} select={setType} />
    {!partner ? <>
      <Text style={ui.label}>Publisher</Text>
      <Button variant="outline" title={shop?.name ?? 'Campus administration'} onPress={() => setSelecting(!selecting)} />
      {selecting ? <View style={ui.card}>
        <Button title="Campus administration" variant="quiet" onPress={() => { setOwner('platform'); setSelecting(false); }} />
        {approved.map(p => <Pressable key={p.id} accessibilityRole="button" style={{ paddingVertical: 10 }}
          onPress={() => { setOwner(p.id); setSelecting(false); }}>
          <Text style={ui.strong}>{p.name}</Text><Text style={ui.caption}>{p.address}</Text>
        </Pressable>)}
      </View> : null}
      <Text style={ui.note}>{shop ? 'This restaurant will see the promotion and redeem its coupons.'
        : 'Administrators redeem coupons issued by the campus.'}</Text>
      {!shop ? <>
        <TextField label="Display name" maxLength={50} value={name} onChangeText={setName} />
        <TextField label="Venue or redemption point" maxLength={140} value={address} onChangeText={setAddress} />
      </> : null}
    </> : null}
    <Text style={ui.label}>Campus</Text>
    <Choices options={areas} selected={area} select={setArea} />
    <TextField label={type === 'Coupon' ? 'Offer' : 'Headline'} maxLength={65}
      placeholder={type === 'Coupon' ? 'RM 5 off lunch' : 'New lunch menu'} value={title} onChangeText={setTitle} />
    <TextField label={type === 'Coupon' ? 'Terms and conditions' : 'Announcement'} maxLength={300}
      multiline style={{ minHeight: 84, textAlignVertical: 'top' }} value={terms} onChangeText={setTerms} />
    <TextField label="Valid through (Malaysia time)" placeholder="YYYY-MM-DD" maxLength={10} value={date} onChangeText={setDate} />
    {complete ? <><Text style={ui.label}>Student preview</Text><OfferCard offer={draft} /></> : null}
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    <Button title={partner ? 'Submit for review' : 'Publish'} loading={busy} style={ui.action} onPress={review} />
    {dialog}
  </View>;
}
