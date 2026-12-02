import React, { useCallback, useEffect, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { getAllOtherUsers } from '../../services/userService';
import { buildMatchList, type MatchCandidate } from '../../services/matchService';
import { getMyRequests } from '../../services/requestService';
import { DiscoverView } from './DiscoverView';
import type { MatchesStackParamList } from '../../navigation/MainTabs';

type Props = NativeStackScreenProps<MatchesStackParamList, 'MatchList'>;

export default function MatchListScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const [matches, setMatches] = useState<MatchCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const load = useCallback(async () => {
    if (!profile) return;
    setLoadError('');
    try {
      const [others, myRequests] = await Promise.all([
        getAllOtherUsers(profile.user_id),
        getMyRequests(profile.user_id),
      ]);
      const unavailableUserIds = myRequests
        .filter((request) => request.status === 'pending' || request.status === 'accepted')
        .map((request) =>
          request.requester_id === profile.user_id ? request.recipient_id : request.requester_id
        );
      setMatches(buildMatchList(profile, others, unavailableUserIds));
    } catch (error: any) {
      setMatches([]);
      setLoadError(error?.message ?? 'Could not load matches. Pull down to try again.');
    }
  }, [profile]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load, retryKey]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const profileIncomplete =
    !profile ||
    profile.food_preferences.length === 0 ||
    profile.available_meal_times.length === 0 ||
    !profile.dining_location.trim();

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
      onEdit={() => navigation.getParent()?.navigate('ProfileTab', { screen: 'EditProfile' })}
      onSelect={(candidate) => navigation.navigate('UserDetail', { candidate })}
    />
  );
}





