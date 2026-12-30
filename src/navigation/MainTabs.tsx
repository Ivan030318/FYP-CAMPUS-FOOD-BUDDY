import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NavigatorScreenParams } from '@react-navigation/native';
import { BottomTabBar, createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MatchListScreen from '../screens/matches/MatchListScreen';
import UserDetailScreen from '../screens/matches/UserDetailScreen';
import RequestsScreen from '../screens/requests/RequestsScreen';
import RequestProfileScreen from '../screens/requests/RequestProfileScreen';
import ChatListScreen from '../screens/chat/ChatListScreen';
import ChatRoomScreen from '../screens/chat/ChatRoomScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import { StudentOffers } from '../screens/offers/StudentOffers';
import EditProfileScreen from '../screens/profile/EditProfileScreen';
import DiningHistoryScreen from '../screens/history/DiningHistoryScreen';
import BlockedUsersScreen from '../screens/profile/BlockedUsersScreen';
import SettingsScreen from '../screens/profile/SettingsScreen';
import UpdatesScreen from '../screens/updates/UpdatesScreen';
import { colors } from '../theme/colors';
import { ink, paper } from '../theme/people';
import type { MatchCandidate } from '../services/matchService';
import { useAuth } from '../context/AuthContext';
import { subscribeToMyRequests } from '../services/requestService';
import { hasUnreadMessage, subscribeToMyChats } from '../services/chatService';
import type { Chat, FoodBuddyRequest } from '../types';
import { CampusBrand } from '../components/CampusBrand';
import { ProfileAvatar } from '../components/ProfilePhoto';

export type MatchesStackParamList = {
  MatchList: undefined;
  UserDetail: { candidate: MatchCandidate };
};

export type ChatsStackParamList = {
  ChatList: undefined;
  ChatRoom: { chatId: string; otherUserName: string; otherUserId: string };
};

export type RequestsStackParamList = {
  RequestsList: { tab?: 'incoming' | 'outgoing' } | undefined;
  RequestProfile: { userId: string };
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  Offers: { wallet?: boolean } | undefined;
  Settings: undefined;
  EditProfile: { selectedRestaurant?: string } | undefined;
  DiningHistory: undefined;
  BlockedUsers: undefined;
};

export type MainTabParamList = {
  MatchesTab: NavigatorScreenParams<MatchesStackParamList> | undefined;
  RequestsTab: NavigatorScreenParams<RequestsStackParamList> | undefined;
  ChatsTab: NavigatorScreenParams<ChatsStackParamList> | undefined;
  UpdatesTab: undefined;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const MatchesStackNav = createNativeStackNavigator<MatchesStackParamList>();
const RequestsStackNav = createNativeStackNavigator<RequestsStackParamList>();
const ChatsStackNav = createNativeStackNavigator<ChatsStackParamList>();
const ProfileStackNav = createNativeStackNavigator<ProfileStackParamList>();

const stackScreenOptions = {
  headerStyle: { backgroundColor: colors.card },
  headerTintColor: colors.primary,
  headerTitleStyle: { color: colors.text, fontSize: 17, fontWeight: '600' as const },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.background },
};

function MatchesStack() {
  return (
    <MatchesStackNav.Navigator screenOptions={stackScreenOptions}>
      <MatchesStackNav.Screen
        name="MatchList"
        component={MatchListScreen}
        options={{ title: 'Discover', headerShown: false }}
      />
      <MatchesStackNav.Screen
        name="UserDetail"
        component={UserDetailScreen}
        options={{ title: 'Profile' }}
      />
    </MatchesStackNav.Navigator>
  );
}

function ChatsStack() {
  return (
    <ChatsStackNav.Navigator screenOptions={stackScreenOptions}>
      <ChatsStackNav.Screen name="ChatList" component={ChatListScreen} options={{ title: 'Chats', headerShown: false }} />
      <ChatsStackNav.Screen
        name="ChatRoom"
        component={ChatRoomScreen}
        getId={({ params }) => params.chatId}
        options={({ route }) => ({ title: route.params.otherUserName })}
      />
    </ChatsStackNav.Navigator>
  );
}

function RequestsStack() {
  return (
    <RequestsStackNav.Navigator screenOptions={stackScreenOptions}>
      <RequestsStackNav.Screen name="RequestsList" component={RequestsScreen} options={{ title: 'Requests', headerShown: false }} />
      <RequestsStackNav.Screen name="RequestProfile" component={RequestProfileScreen} options={{ title: 'Profile' }} />
    </RequestsStackNav.Navigator>
  );
}

function ProfileStack() {
  return (
    <ProfileStackNav.Navigator screenOptions={stackScreenOptions}>
      <ProfileStackNav.Screen
        name="ProfileHome"
        component={ProfileScreen}
        options={{ title: 'My Profile', headerShown: false }}
      />
      <ProfileStackNav.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{ title: 'Edit Profile' }}
      />
      <ProfileStackNav.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', headerTitle: '' }} />
      <ProfileStackNav.Screen
        name="DiningHistory"
        component={DiningHistoryScreen}
        options={{ title: 'Dining History' }}
      />
      <ProfileStackNav.Screen name="Offers" component={StudentOffers} options={{
        title: 'Offers & coupons', headerBackButtonDisplayMode: 'minimal', headerTitleAlign: 'center',
        headerStyle: { backgroundColor: paper }, headerTintColor: ink,
      }} />
      <ProfileStackNav.Screen name="BlockedUsers" component={BlockedUsersScreen} options={{ title: 'Blocked Users' }} />
    </ProfileStackNav.Navigator>
  );
}

const TAB_ICONS: Record<keyof MainTabParamList, React.ComponentProps<typeof Ionicons>['name']> = {
  MatchesTab: 'compass-outline',
  RequestsTab: 'people-outline',
  ChatsTab: 'chatbubble-ellipses-outline',
  UpdatesTab: 'notifications-outline',
  ProfileTab: 'person-outline',
};
const ACTIVE_ICONS: typeof TAB_ICONS = {
  MatchesTab: 'compass',
  RequestsTab: 'people',
  ChatsTab: 'chatbubble-ellipses',
  UpdatesTab: 'notifications',
  ProfileTab: 'person',
};
const tabLabels: Record<keyof MainTabParamList, string> = {
  MatchesTab: 'Discover', RequestsTab: 'Requests', ChatsTab: 'Chats', UpdatesTab: 'Updates', ProfileTab: 'Profile',
};

function DesktopRail({ state, navigation, descriptors, insets }: BottomTabBarProps) {
  const { profile } = useAuth();
  return <View style={[railStyles.rail, { paddingTop: insets.top + 29, paddingBottom: insets.bottom + 22, paddingLeft: insets.left + 14 }]}>
    <View style={railStyles.brand}><CampusBrand stacked /></View>
    <View accessibilityRole="tablist" style={railStyles.menu}>
      {state.routes.map((route, index) => {
        const name = route.name as keyof MainTabParamList;
        const selected = state.index === index;
        const badge = descriptors[route.key].options.tabBarBadge;
        return <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected }}
          accessibilityLabel={badge ? `${tabLabels[name]}, ${badge} new` : tabLabels[name]}
          onPress={() => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }}
          onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
          style={({ pressed }) => [railStyles.item, selected && railStyles.active, pressed && railStyles.pressed]}>
          <Ionicons name={(selected ? ACTIVE_ICONS : TAB_ICONS)[name]} size={22} color={selected ? colors.primary : colors.textMuted} />
          <Text style={[railStyles.label, selected && railStyles.activeLabel]}>{tabLabels[name]}</Text>
          {badge ? <Text style={railStyles.badge}>{badge}</Text> : null}
        </Pressable>;
      })}
    </View>
    {profile ? <View style={railStyles.account}>
      <ProfileAvatar uid={profile.user_id} name={profile.display_name} size={34} />
      <Text style={railStyles.accountName} numberOfLines={1}>{profile.display_name}</Text>
    </View> : null}
  </View>;
}

export default function MainTabs() {
  const insets = useSafeAreaInsets();
  const desktop = useWindowDimensions().width >= 1000;
  const { firebaseUser, profile } = useAuth();
  const [requests, setRequests] = useState<FoodBuddyRequest[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);

  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeToMyRequests(firebaseUser.uid, setRequests);
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    return subscribeToMyChats(firebaseUser.uid, setChats);
  }, [firebaseUser]);

  const pendingIncomingCount = useMemo(
    () => requests.filter((request) => request.recipient_id === firebaseUser?.uid && request.status === 'pending'
      && !profile?.blocked_users.includes(request.requester_id)).length,
    [requests, firebaseUser, profile]
  );
  const unreadChatCount = useMemo(
    () => firebaseUser ? chats.filter((chat) => {
      const otherUserId = chat.user_ids.find((id) => id !== firebaseUser.uid);
      return !otherUserId || (!profile?.blocked_users.includes(otherUserId) && hasUnreadMessage(chat, firebaseUser.uid));
    }).length : 0,
    [chats, firebaseUser, profile]
  );

  return (
    <Tab.Navigator
      tabBar={props => desktop ? <DesktopRail {...props} /> : <BottomTabBar {...props} />}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarAccessibilityLabel: tabLabels[route.name],
        tabBarPosition: desktop ? 'left' : 'bottom',
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ focused, color }) => <View style={[railStyles.mobileIcon, focused && railStyles.mobileActive]}>
          <Ionicons name={(focused ? ACTIVE_ICONS : TAB_ICONS)[route.name]} size={21} color={color} />
        </View>,
        tabBarStyle: {
          height: 62 + Math.max(insets.bottom, 8),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
          borderTopColor: colors.border,
          backgroundColor: colors.card,
          elevation: 0,
        },
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      })}
    >
      <Tab.Screen name="MatchesTab" component={MatchesStack} options={{ title: 'Discover' }} />
      <Tab.Screen name="RequestsTab" component={RequestsStack} options={{ title: 'Requests' }} />
      <Tab.Screen
        name="ChatsTab"
        component={ChatsStack}
        options={{
          title: 'Chats',
          tabBarAccessibilityLabel: unreadChatCount ? `Chats, ${unreadChatCount} unread` : 'Chats',
          tabBarBadge: unreadChatCount || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: '#fff', fontSize: 10, minWidth: 17, height: 17 },
        }}
      />
      <Tab.Screen
        name="UpdatesTab"
        component={UpdatesScreen}
        options={{
          title: 'Updates',
          tabBarAccessibilityLabel: pendingIncomingCount ? `Updates, ${pendingIncomingCount} new` : 'Updates',
          tabBarBadge: pendingIncomingCount || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: '#fff', fontSize: 10, minWidth: 17, height: 17 },
        }}
      />
      <Tab.Screen name="ProfileTab" component={ProfileStack} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
}

const railStyles = StyleSheet.create({
  rail: { width: 223, backgroundColor: colors.card, borderRightWidth: 1, borderColor: colors.border, paddingRight: 14 },
  brand: { paddingHorizontal: 7, marginBottom: 35 },
  menu: { gap: 5 },
  item: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, borderRadius: 11 },
  active: { backgroundColor: colors.primarySoft },
  pressed: { opacity: 0.68 },
  label: { flex: 1, color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  activeLabel: { color: colors.primaryDark, fontWeight: '800' },
  badge: { color: colors.card, backgroundColor: colors.primary, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 1, fontSize: 11, fontWeight: '800' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 15, marginHorizontal: 6, marginTop: 'auto', borderTopWidth: 1, borderColor: colors.border },
  accountName: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.text },
  mobileIcon: { width: 42, height: 29, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mobileActive: { backgroundColor: colors.primarySoft },
});

