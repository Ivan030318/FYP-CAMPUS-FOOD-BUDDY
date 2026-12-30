import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { firestore } from '../../config/firebase';
import { getDiscoverDirectory, latestMealCompletion, readBuddyAreas, readDiscoveryArea, saveDiscoveryArea } from '../../services/discoverDirectory';
import { areaLifetime, isCurrentArea, type TimedArea, type DiscoveryArea,
  buildMatchList, canRediscoverMeal, hasDiningPreferences, requestedBuddyIds, specificFoods, type MatchCandidate } from '../../services/matchService';
import { getMyRequests } from '../../services/requestService';
import { DiscoverView } from './DiscoverView';
import type { MainTabParamList, MatchesStackParamList } from '../../navigation/MainTabs';

type Props = NativeStackScreenProps<MatchesStackParamList, 'MatchList'>;

export default function MatchListScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const [area, setArea] = useState<TimedArea>();
  const [expiresAt, setExpiresAt] = useState<number>();
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const requestVersion = useRef(0);
  const hasLoaded = useRef(false);
  // A buddy can opt back in while this tab is out of focus.
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoadError('');
    try {
      if (!profile) return;
      const home = await readDiscoveryArea(firestore, profile.user_id);
      if (version !== requestVersion.current) return;
      setArea(home);
      const expiry = home && !('campus' in home) ? home.updatedAt + areaLifetime : Infinity;
      setExpiresAt(expiry > Date.now() ? expiry : undefined);
      if (!hasDiningPreferences(profile) || !isCurrentArea(home)) {
        setMatches([]);
        return;
      }
      const meals = profile.available_meal_times;
      const foods = specificFoods(profile);
      const [others, myRequests] = await Promise.all([
        getDiscoverDirectory(firestore, profile.user_id, meals, foods),
        getMyRequests(profile.user_id),
      ]);
      if (version !== requestVersion.current) return;
      const excluded = new Set(requestedBuddyIds(profile.user_id, myRequests));
      const accepted = new Map(myRequests.filter(r => r.status === 'accepted').map(r =>
        [r.requester_id === profile.user_id ? r.recipient_id : r.requester_id, r.request_id]));
      const ids = others.map(user => user.user_id).filter(id =>
        !profile.blocked_users.includes(id) && (!excluded.has(id) || accepted.has(id)));
      const areas = await readBuddyAreas(firestore, ids);
      if (version !== requestVersion.current) return;
      areas.set(profile.user_id, home);
      // Load up to the maximum once so changing radius is instant.
      const ranked = buildMatchList(profile, others, areas, 10);
      let nextExpiry = expiry;
      for (const match of ranked) {
        const buddyArea = areas.get(match.profile.user_id);
        if (buddyArea && !('campus' in buddyArea)) {
          nextExpiry = Math.min(nextExpiry, buddyArea.updatedAt + areaLifetime);
        }
      }
      setExpiresAt(nextExpiry);
      const visible = await Promise.all(ranked.map(async candidate => {
        const id = candidate.profile.user_id;
        if (!excluded.has(id)) return candidate;
        const chat = accepted.get(id);
        if (chat && canRediscoverMeal(await latestMealCompletion(firestore, chat), Date.now(), candidate.profile.discover_again_at)) {
          return { ...candidate, previousChatId: chat };
        }
      }));
      if (version === requestVersion.current) setMatches(visible.filter((m): m is MatchCandidate => !!m));
    } catch (error: any) {
      if (version !== requestVersion.current) return;
      setMatches([]);
      setLoadError('Could not load matches. Please try again.');
    } finally {
      if (version === requestVersion.current) {
        hasLoaded.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [profile]);

  useFocusEffect(useCallback(() => {
    if (!hasLoaded.current) setLoading(true);
    void load();
    return () => { requestVersion.current++; };
  }, [load, retryKey]));

  useFocusEffect(useCallback(() => {
    if (!expiresAt || !Number.isFinite(expiresAt)) return;
    const timer = setTimeout(() => {
      setMatches([]);
      setLoading(true);
      void load();
    }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt, load]));

  const changeArea = async (next: DiscoveryArea | null) => {
    if (!profile) return;
    await saveDiscoveryArea(firestore, profile.user_id, next);
    setMatches([]);
    setLoading(true);
    await load();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
  };

  const removeCandidate = (uid: string) => {
    // An older refresh may still contain the card that just left the deck.
    requestVersion.current++;
    setRefreshing(false);
    setMatches(current => current.filter(candidate => candidate.profile.user_id !== uid));
  };

  const profileIncomplete = !hasDiningPreferences(profile);
  const editProfile = (selectedRestaurant?: string) => {
    navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('ProfileTab', {
      screen: 'EditProfile',
      params: selectedRestaurant ? { selectedRestaurant } : undefined,
    });
  };

  return (
    <DiscoverView
      key={profile?.user_id}
      profile={profile}
      area={area}
      onChangeArea={changeArea}
      incomplete={profileIncomplete}
      matches={matches}
      loading={loading}
      refreshing={refreshing}
      error={loadError}
      onRefresh={onRefresh}
      onRetry={() => setRetryKey((key) => key + 1)}
      onEdit={() => editProfile()}
      onChooseRestaurant={editProfile}
      onChat={(chatId, buddy) => navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('ChatsTab', {
        screen: 'ChatRoom', initial: false, params: { chatId, otherUserId: buddy.user_id, otherUserName: buddy.display_name },
      })}
      onSelect={(candidate) => navigation.navigate('UserDetail', { candidate })}
      onRemoveCandidate={removeCandidate}
    />
  );
}





