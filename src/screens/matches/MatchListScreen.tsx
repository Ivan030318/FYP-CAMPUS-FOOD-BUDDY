import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { firestore } from '../../config/firebase';
import { getDiscoverDirectory, latestMealCompletion } from '../../services/discoverDirectory';
import { buildMatchList, canRediscoverMeal, hasDiningPreferences, requestedBuddyIds, specificFoods, type MatchCandidate } from '../../services/matchService';
import { getMyRequests } from '../../services/requestService';
import { DiscoverView } from './DiscoverView';
import type { MainTabParamList, MatchesStackParamList } from '../../navigation/MainTabs';

type Props = NativeStackScreenProps<MatchesStackParamList, 'MatchList'>;

export default function MatchListScreen({ navigation }: Props) {
  const { profile } = useAuth();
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
      if (!profile || !hasDiningPreferences(profile)) {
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
      const ranked = buildMatchList(profile, others);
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
      profile={profile}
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





