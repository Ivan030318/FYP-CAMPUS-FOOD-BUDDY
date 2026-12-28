import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TextField } from '../../components/TextField';
import { Button } from '../../components/Button';
import { firestore } from '../../config/firebase';
import { lookupCoupon, redeemCoupon, type Coupon } from '../../services/promotions';
import { OfferCard, ui, useNow } from './OfferUI';
import { ink } from '../../theme/people';

export function Redeem() {
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState<Coupon>();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const now = useNow();
  async function search() {
    setBusy(true); setError(''); setSuccess(''); setChecked(false); setCoupon(undefined);
    try { setCoupon(await lookupCoupon(firestore, code)); }
    catch { setError('Couldn’t find a coupon for this issuer. Check the code and connection.'); }
    finally { setBusy(false); }
  }
  async function redeem() {
    if (!coupon || !checked || busy) return;
    setBusy(true);
    try {
      await redeemCoupon(firestore, coupon.id, checked);
      setSuccess('Redeemed · ' + coupon.offer.title);
      setCode('');
    } catch { setError('Redemption not confirmed. Check the code again before applying the discount.'); }
    finally { setCoupon(undefined); setChecked(false); setBusy(false); }
  }
  return <View>
    <TextField label="Student’s coupon code" value={code} autoCapitalize="characters" autoCorrect={false}
      editable={!busy} maxLength={16} placeholder="XXXX XXXX XXXX" onChangeText={value => {
        setCode(value); setCoupon(undefined); setError(''); setSuccess(''); setChecked(false);
      }} />
    <Button title="Check code" variant="outline" disabled={!code.trim() || busy} onPress={() => void search()} />
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    {success ? <Text accessibilityLiveRegion="polite" style={ui.good}>{success}</Text> : null}
    {coupon ? <View style={{ marginTop: 20 }}>
      <OfferCard offer={coupon.offer}>
        {coupon.usedAt ? <Text style={ui.error}>Already redeemed</Text>
          : coupon.offer.endsAt <= now ? <Text style={ui.error}>This coupon has expired.</Text> : <>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} disabled={busy}
              onPress={() => setChecked(!checked)} style={[ui.horizontal, { minHeight: 54 }]}>
              <Ionicons name={checked ? 'checkbox' : 'square-outline'} color={ink} size={23} />
              <Text style={[ui.terms, { flex: 1 }]}>I checked the student’s physical or digital student ID.</Text>
            </Pressable>
            <Button title="Redeem once" disabled={!checked} style={ui.action} loading={busy} onPress={() => void redeem()} />
          </>}
      </OfferCard>
    </View> : null}
  </View>;
}
