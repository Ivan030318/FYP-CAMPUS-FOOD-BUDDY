import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { firestore } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/Button';
import { claimCoupon, watchPromotions, watchWallet, type Coupon, type Promotion } from '../../services/promotions';
import type { ProfileStackParamList } from '../../navigation/MainTabs';
import { people, ink, rule, serif } from '../../theme/people';
import { colors } from '../../theme/colors';
import { OfferCard, ui, useNow } from './OfferUI';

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
      <Text numberOfLines={1} style={ui.caption}>{featured ? featured.name + ' · ' + featured.address : 'Browse local restaurants and your wallet'}</Text>
    </View>
    <Ionicons name="arrow-forward" size={20} color={ink} />
  </Pressable>;
}

type Props = NativeStackScreenProps<ProfileStackParamList, 'Offers'>;
export function StudentOffers({ route }: Props) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser!.uid;
  const [tab, setTab] = useState<'Browse' | 'My coupons'>(route.params?.wallet ? 'My coupons' : 'Browse');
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
  const visible = offers?.filter(o => o.endsAt > now) ?? [];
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

  return <View style={people.screen}>
    <View accessibilityRole="tablist" style={styles.tabs}>
      {(['Browse', 'My coupons'] as const).map(label => (
        <Pressable key={label} accessibilityRole="tab" aria-selected={tab === label}
          onPress={() => { setTab(label); setError(''); setShown(''); }}
          style={({ pressed }) => [styles.tab, tab === label && styles.active, pressed && people.pressed]}>
          <Text style={[styles.label, tab === label && styles.selected]}>{label}</Text>
        </Pressable>
      ))}
    </View>
    <ScrollView key={tab} contentContainerStyle={[ui.body, styles.list]}>
      {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
      {failed ? <Button title="Reconnect to offers" variant="outline" onPress={() => setRetry(n => n + 1)} />
        : !offers || !wallet ? <ActivityIndicator color={ink} /> : tab === 'Browse' ? <>
          {!visible.length ? <EmptyOffers /> : null}
          {visible.map(p => <OfferCard key={p.id} offer={p}>
            {p.kind === 'coupon' ? owned.has(p.id)
              ? <Button variant="quiet" title="View in my coupons" onPress={() => setTab('My coupons')} />
              : <Button title="Claim coupon" style={ui.action} loading={busy === p.id} disabled={!!busy} onPress={() => void claim(p)} />
              : null}
          </OfferCard>)}
        </> : <>
          {wallet.length ? <Text style={ui.note}>At checkout, show your student ID and coupon code. Each code works once.</Text>
            : <EmptyOffers browse={() => { setTab('Browse'); setError(''); setShown(''); }} />}
          {wallet.map(c => <OfferCard key={c.id} offer={c.offer}>
            {c.usedAt ? <Text style={ui.good}>Redeemed · {c.usedAt.toDate().toLocaleDateString()}</Text>
              : c.offer.endsAt <= now ? <Text style={ui.note}>Expired</Text>
              : shown === c.id ? <View>
                <Text selectable style={ui.code}>{c.id.match(/.{4}/g)?.join(' ')}</Text>
                <Text style={ui.caption}>{c.offer.owner === 'platform' ? 'Show to an administrator.' : 'Show to the restaurant team.'}</Text>
                <Button variant="quiet" title="Hide code" onPress={() => setShown('')} />
              </View> : <Button style={ui.action} title="Show code" onPress={() => setShown(c.id)} />}
          </OfferCard>)}
        </>}
    </ScrollView>
  </View>;
}

function EmptyOffers({ browse }: { browse?: () => void }) {
  return <View style={styles.empty}>
    <Ionicons name={browse ? 'wallet-outline' : 'ticket-outline'} size={36} color={colors.secondary} />
    <Text accessibilityRole="header" style={styles.title}>{browse ? 'No coupons yet' : 'No offers yet'}</Text>
    <Text style={styles.hint}>{browse ? 'Coupons you claim will appear here.' : 'Check back soon for new restaurant deals.'}</Text>
    {browse ? <Pressable accessibilityRole="button" onPress={browse}
      style={({ pressed }) => [styles.link, pressed && people.pressed]}>
      <Text style={styles.linkLabel}>Browse offers</Text>
      <Ionicons name="arrow-forward" size={16} color={colors.secondary} />
    </Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 680, paddingHorizontal: 20 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: rule },
  active: { borderBottomWidth: 2, borderBottomColor: ink, paddingBottom: 11 },
  label: { color: colors.textMuted, fontSize: 15, fontWeight: '500' },
  selected: { color: ink, fontWeight: '600' },
  list: { flexGrow: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 32 },
  title: { fontFamily: serif, fontSize: 26, letterSpacing: -0.5, color: ink, marginTop: 16, textAlign: 'center' },
  hint: { fontSize: 15, color: colors.textMuted, lineHeight: 22, textAlign: 'center', marginTop: 8, maxWidth: 260 },
  link: { flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 44, marginTop: 12 },
  linkLabel: { color: colors.secondary, fontSize: 15, fontWeight: '600' },
  preview: { marginTop: 14, paddingVertical: 16, paddingHorizontal: 18, backgroundColor: colors.secondarySoft,
    borderRadius: 16, flexDirection: 'row', gap: 12, alignItems: 'center' },
});
