import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { firestore } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { areas, claimCoupon, watchPromotions, watchWallet, type Area, type Coupon, type Promotion } from '../../services/promotions';
import type { ProfileStackParamList } from '../../navigation/MainTabs';
import { people, ink } from '../../theme/people';
import { colors } from '../../theme/colors';
import { OfferCard, Choices, ui, useNow } from './OfferUI';

export function OffersPreview({ open }: { open: () => void }) {
  const [offers, setOffers] = useState<Promotion[]>([]);
  const now = useNow();
  useEffect(() => watchPromotions(firestore, 'live', setOffers, () => setOffers([])), []);
  const active = offers.filter(o => o.endsAt > now);
  const featured = active.find(o => o.kind === 'ad') ?? active[0];
  return <Pressable accessibilityRole="button" onPress={open}
    style={({ pressed }) => [styles.preview, pressed && people.pressed]}>
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={ui.kicker}>{featured?.kind === 'ad' ? 'ADVERTISEMENT' : 'STUDENT DEALS'}</Text>
      <Text numberOfLines={2} style={ui.strong}>{featured?.title ?? 'Offers & coupons'}</Text>
      <Text numberOfLines={1} style={ui.caption}>{featured ? featured.name + ' · ' + featured.area : 'Browse local restaurants and your wallet'}</Text>
    </View>
    <Ionicons name="arrow-forward" size={20} color={ink} />
  </Pressable>;
}

type Props = NativeStackScreenProps<ProfileStackParamList, 'Offers'>;
export function StudentOffers({ route }: Props) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser!.uid;
  const [tab, setTab] = useState<'Browse' | 'My coupons'>(route.params?.wallet ? 'My coupons' : 'Browse');
  const [area, setArea] = useState<Area>('All campuses');
  const [offers, setOffers] = useState<Promotion[]>();
  const [wallet, setWallet] = useState<Coupon[]>();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shown, setShown] = useState('');
  const now = useNow();
  useEffect(() => {
    setTab(route.params?.wallet ? 'My coupons' : 'Browse');
  }, [route.params]);
  useEffect(() => {
    setFailed(false);
    setWallet(undefined);
    setOffers(undefined);
    const fail = () => setFailed(true);
    const timer = setTimeout(() => setFailed(true), 15000);
    let received = 0;
    const ready = (part: number) => {
      received |= part;
      if (received === 3) { clearTimeout(timer); setFailed(false); }
    };
    const stop = watchPromotions(firestore, 'live', list => { setOffers(list); ready(1); }, fail);
    const stopWallet = watchWallet(firestore, uid, list => { setWallet(list); ready(2); }, fail);
    return () => { clearTimeout(timer); stop(); stopWallet(); };
  }, [uid, retry]);
  const visible = offers?.filter(o => o.endsAt > now &&
    (area === 'All campuses' || o.area === 'All campuses' || area === o.area)) ?? [];
  const owned = new Set(wallet?.map(c => c.promotionId));
  async function claim(p: Promotion) {
    if (busy) return;
    setBusy(p.id);
    setError('');
    try {
      await claimCoupon(firestore, uid, p);
      setTab('My coupons');
      setShown('');
    } catch {
      setError('Couldn’t claim this offer. Check your wallet or try again.');
    } finally { setBusy(''); }
  }

  return <ScrollView style={people.screen} contentContainerStyle={ui.body}>
    <Choices options={['Browse', 'My coupons'] as const} selected={tab} select={value => {
      setTab(value); setError(''); setShown('');
    }} />
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    {failed ? <Button title="Reconnect to offers" variant="outline" onPress={() => setRetry(n => n + 1)} />
      : !offers || !wallet ? <ActivityIndicator color={ink} /> : tab === 'Browse' ? <>
        <Choices options={areas} selected={area} select={setArea} />
        {!visible.length ? <Text style={ui.note}>No offers here yet. Check back later or choose another campus.</Text> : null}
        {visible.map(p => <OfferCard key={p.id} offer={p}>
          {p.kind === 'coupon' ? owned.has(p.id)
            ? <Button variant="quiet" title="View in my coupons" onPress={() => setTab('My coupons')} />
            : <Button title="Claim coupon" style={ui.action} loading={busy === p.id} disabled={!!busy} onPress={() => void claim(p)} />
            : null}
        </OfferCard>)}
      </> : <>
        <Text style={ui.note}>{wallet.length ? 'At checkout, show your student ID and coupon code. Each code works once.'
          : 'Claim a coupon in Browse to save it here.'}</Text>
        {wallet.map(c => <OfferCard key={c.id} offer={c.offer}>
          {c.usedAt ? <Text style={ui.good}>Redeemed · {c.usedAt.toDate().toLocaleDateString()}</Text>
            : c.offer.endsAt <= now ? <Text style={ui.note}>Expired</Text>
            : shown === c.id ? <View>
              <Text selectable style={ui.code}>{c.id.match(/.{4}/g)?.join(' ')}</Text>
              <Text style={ui.caption}>{c.offer.owner === 'platform' ? 'Show to a campus administrator.' : 'Show to the restaurant team.'}</Text>
              <Button variant="quiet" title="Hide code" onPress={() => setShown('')} />
            </View> : <Button style={ui.action} title="Show code" onPress={() => setShown(c.id)} />}
        </OfferCard>)}
      </>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  preview: { marginTop: 14, paddingVertical: 16, paddingHorizontal: 18, backgroundColor: colors.secondarySoft,
    borderRadius: 16, flexDirection: 'row', gap: 12, alignItems: 'center' },
});
