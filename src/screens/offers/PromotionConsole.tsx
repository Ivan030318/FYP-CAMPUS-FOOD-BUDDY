import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { firestore } from '../../config/firebase';
import { Button } from '../../components/Button';
import { useConfirmAction } from '../../components/ConfirmAction';
import { ink, people } from '../../theme/people';
import { reviewPartner, reviewPromotion, watchPartners, watchPromotions, type Partner, type Promotion } from '../../services/promotions';
import { Choices, OfferCard, ui, useNow } from './OfferUI';
import { OfferEditor } from './OfferEditor';
import { Redeem } from './Redeem';

export function MerchantHome() {
  const { partner, emailVerified, sendVerificationEmail, refreshEmailVerification, retryProfile, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  if (!partner) return null;
  if (partner.status === 'approved' && emailVerified) return <PromotionConsole />;
  async function verify(resend: boolean) {
    setLoading(true);
    try {
      if (resend) { await sendVerificationEmail(); setMessage('Verification email sent.'); }
      else if (await refreshEmailVerification()) await retryProfile();
      else setMessage('Open the verification link in your inbox first.');
    } catch { setMessage('Couldn’t check your email right now. Please try again.'); }
    finally { setLoading(false); }
  }
  return <ScrollView style={people.screen} contentContainerStyle={[ui.body, { paddingTop: insets.top + 36 }]}>
    <Text style={ui.kicker}>RESTAURANT PARTNER</Text>
    <Text style={ui.heading}>{partner.name}</Text>
    <Text style={ui.note}>{partner.address}</Text>
    <View style={ui.card}>
      <Text style={ui.strong}>{partner.status === 'declined' ? 'Application declined'
        : partner.status === 'pending' ? 'Awaiting admin approval' : 'Restaurant approved'}</Text>
      {partner.status !== 'declined' && !emailVerified ? <>
        <Text style={ui.note}>Open the verification email sent to {partner.email} to finish setting up your account.</Text>
        <Button title="I verified my email" loading={loading} onPress={() => void verify(false)} style={ui.action} />
        <Button title="Resend email" variant="quiet" disabled={loading} onPress={() => void verify(true)} />
      </> : partner.status === 'pending' ? <Button title="Check approval" variant="outline" onPress={() => void retryProfile()} />
        : <Text style={ui.note}>Contact campus administration about your application.</Text>}
      {message ? <Text style={ui.note}>{message}</Text> : null}
    </View>
    <Button title="Log out" variant="quiet" onPress={() => void logout()} />
  </ScrollView>;
}

type Tab = 'Partners' | 'Offers' | 'Create' | 'Redeem';

export function PromotionConsole() {
  const { isAdmin, partner, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('Offers');
  const [partners, setPartners] = useState<Partner[]>();
  const [posts, setPosts] = useState<Promotion[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirmAction();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    setFailed(false);
    const fail = () => setFailed(true);
    const stopPartners = isAdmin ? watchPartners(firestore, setPartners, fail) : undefined;
    const stopPosts = watchPromotions(firestore, isAdmin ? 'admin' : { owner: partner!.id }, setPosts, fail);
    return () => { stopPosts(); stopPartners?.(); };
  }, [isAdmin, partner, retry]);
  const change = (next: Tab) => {
    setError(''); setMessage(''); setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  function decide(title: string, description: string, label: string, action: () => Promise<void>) {
    confirm({ title, message: description, confirmLabel: label, onConfirm: async () => {
      setBusy(true); setError(''); setMessage('');
      try { await action(); }
      catch { setError('Couldn’t save the change. Check the latest status and try again.'); }
      finally { setBusy(false); }
    } });
  }
  const pending = posts?.filter(p => p.status === 'pending') ?? [];
  const list = [...pending, ...(posts?.filter(p => p.status !== 'pending') ?? [])];
  const tabs: Tab[] = isAdmin ? ['Offers', 'Partners', 'Create', 'Redeem'] : ['Offers', 'Create', 'Redeem'];
  return <KeyboardAvoidingView style={people.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.body,
      { paddingTop: isAdmin ? 16 : insets.top + 14, paddingBottom: insets.bottom + 48 }]}>
      {partner ? <>
        <View style={ui.horizontal}>
          <Text style={ui.kicker}>RESTAURANT PARTNER</Text>
          <Button variant="quiet" title="Log out" onPress={() => void logout()} />
        </View>
        <Text style={ui.heading}>{partner.name}</Text>
        <Text style={ui.note}>{partner.address}</Text>
      </> : null}
      <Choices options={tabs} selected={tab} select={change} />
      {error ? <Text style={ui.error} accessibilityRole="alert">{error}</Text> : null}
      {message ? <Text style={ui.note} accessibilityLiveRegion="polite">{message}</Text> : null}
      {tab === 'Redeem' ? <Redeem /> : failed
        ? <Button title="Retry loading offers" onPress={() => setRetry(n => n + 1)} />
        : !posts || (isAdmin && !partners) ? <ActivityIndicator color={ink} />
        : tab === 'Create' ? <OfferEditor partner={partner} partners={partners ?? []} done={() => {
          change('Offers'); setMessage(isAdmin ? 'Published to students.' : 'Submitted for admin review.');
        }} /> : tab === 'Partners' ? <>
          <Text style={ui.note}>Verify the business and contact details before approving a restaurant. Only approved partners can submit promotions.</Text>
          {!partners?.length ? <Text style={ui.strong}>No applications yet</Text> : null}
          {partners?.map(p => <View key={p.id} style={ui.card}>
            <Text style={ui.kicker}>{p.status.toUpperCase()}</Text>
            <Text style={ui.strong}>{p.name}</Text>
            <Text style={ui.terms}>{p.address}</Text>
            <Text selectable style={ui.caption}>{p.email}</Text>
            {p.status === 'pending' ? <View style={ui.horizontal}>
              <Button title="Decline" style={ui.half} disabled={busy} variant="outline"
                onPress={() => decide('Decline application?', p.name, 'Decline', () => reviewPartner(firestore, p.id, 'declined'))} />
              <Button title="Approve" style={ui.half} disabled={busy}
                onPress={() => decide('Approve restaurant?', p.name + ' · ' + p.email, 'Approve', () => reviewPartner(firestore, p.id, 'approved'))} />
            </View> : null}
          </View>)}
        </> : <>
          {isAdmin ? <Text style={ui.note}>{pending.length} offers awaiting review · {partners?.filter(p => p.status === 'pending').length} new restaurant applications</Text> : null}
          {!list.length ? <View style={ui.card}>
            <Text style={ui.headline}>Your first promotion</Text>
            <Text style={ui.note}>Offer a student discount or announce something new on the menu.</Text>
            <Button title="Create promotion" style={ui.action} onPress={() => change('Create')} />
          </View> : null}
          {list.map(p => <OfferCard offer={p} key={p.id}>
            <Text style={ui.good}>{p.endsAt <= now ? 'Expired' : p.status === 'pending' ? 'Awaiting review'
              : p.status === 'live' ? 'Published' : p.status === 'closed' ? 'Closed' : 'Declined'}</Text>
            {isAdmin && p.status === 'pending' ? <View style={ui.horizontal}>
              <Button title="Decline" style={ui.half} disabled={busy} variant="outline"
                onPress={() => decide('Decline promotion?', p.title, 'Decline', () => reviewPromotion(firestore, p.id, 'declined'))} />
              <Button title="Publish" style={ui.half} disabled={busy || p.endsAt <= now}
                onPress={() => decide('Publish to students?', p.name + ' · ' + p.title, 'Publish', () => reviewPromotion(firestore, p.id, 'live'))} />
            </View> : p.status === 'live' || p.status === 'pending'
              ? <Button variant="quiet" title={p.status === 'live' ? 'End promotion' : 'Withdraw'} disabled={busy}
                onPress={() => decide('Close promotion?', p.kind === 'coupon' ? 'Claimed coupons stay valid until expiry.' : p.title,
                  'Close', () => reviewPromotion(firestore, p.id, 'closed'))} /> : null}
          </OfferCard>)}
        </>}
    </ScrollView>
    {dialog}
  </KeyboardAvoidingView>;
}
