import React, { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useAuth } from '../../context/AuthContext';
import { firestore } from '../../config/firebase';
import { getDiscoverDirectory } from '../../services/discoverDirectory';
import { buildMatchList, hasDiningPreferences, requestedBuddyIds, specificFoods, type MatchCandidate } from '../../services/matchService';
import { getMyRequests } from '../../services/requestService';
import type { PublicUserProfile } from '../../types';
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
  // Reuse the public directory on short trips to a profile. Never cache request
  // status or the active student's preferences, and always honor a manual refresh.
  const directory = useRef<{ key: string; expires: number; users: PublicUserProfile[] } | null>(null);
  const load = useCallback(async (force = false) => {
    const version = ++requestVersion.current;
    setLoadError('');
    try {
      if (!profile || !hasDiningPreferences(profile)) {
        directory.current = null;
        setMatches([]);
        return;
      }
      const meals = profile.available_meal_times;
      const foods = specificFoods(profile);
      const key = JSON.stringify([profile.user_id, meals, foods]);
      const cached = directory.current;
      const reuse = !force && cached !== null && cached.key === key && cached.expires > Date.now() && cached.users.length > 0;
      const [others, myRequests] = await Promise.all([
        reuse ? cached.users : getDiscoverDirectory(firestore, profile.user_id, meals, foods),
        getMyRequests(profile.user_id),
      ]);
      if (version !== requestVersion.current) return;
      if (!reuse) directory.current = { key, expires: Date.now() + 30_000, users: others };
      setMatches(buildMatchList(profile, others, requestedBuddyIds(profile.user_id, myRequests)));
    } catch (error: any) {
      if (version !== requestVersion.current) return;
      directory.current = null;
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
    await load(true);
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
      onSelect={(candidate) => navigation.navigate('UserDetail', { candidate })}
      onRemoveCandidate={removeCandidate}
    />
  );
}





