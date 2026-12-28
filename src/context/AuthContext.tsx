import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  onAuthStateChanged,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, firestore } from '../config/firebase';
import { getUserProfile } from '../services/userService';
import { partnerAccount, type Partner } from '../services/promotions';
import { ensureUserProfile } from '../services/accountProfile';
import { isAdmin as checkIsAdmin } from '../services/reportService';
import { getMySuspension } from '../services/suspensionService';
import { clearPhoneAlerts, usePhoneAlerts } from '../services/phoneAlerts';
import type { UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  partner: Partner | null;
  initializing: boolean;
  isAdmin: boolean;
  accountSuspended: boolean;
  emailVerified: boolean;
  verificationFailed: boolean;
  profileError: string | null;
  phoneAlerts: ReturnType<typeof usePhoneAlerts>;
  refreshProfile: () => Promise<void>;
  retryProfile: () => Promise<void>;
  register: (email: string, password: string, displayName: string, address?: string) => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const ADMIN_USERNAME = 'admin';
const adminLoginEmail = process.env.EXPO_PUBLIC_ADMIN_LOGIN_EMAIL?.trim().toLowerCase();

function adminLoginError(code: 'admin-login/not-configured' | 'admin-login/not-authorized') {
  return Object.assign(new Error(code), { code });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [partner, setPartner] = useState<Partner | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accountSuspended, setAccountSuspended] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const pendingAdminLogin = useRef<Promise<string> | null>(null);

  const [verificationFailed, setVerificationFailed] = useState(false);
  const registration = useRef<{ email: string; displayName: string; address?: string } | null>(null);
  const loadVersion = useRef(0);
  const phoneAlerts = usePhoneAlerts(!initializing && !isAdmin && !accountSuspended ? profile?.user_id : undefined);

  const loadProfile = useCallback(async (user: User, roleVerified = false) => {
    const version = ++loadVersion.current;
    const isCurrent = () => version === loadVersion.current && auth.currentUser?.uid === user.uid;
    try {
      const suspension = await getMySuspension(user.uid);
      if (!isCurrent()) return;
      setAccountSuspended(Boolean(suspension));
      if (suspension) {
        setProfile(null);
        setProfileError(null);
        setIsAdmin(false);
        return;
      }

      const signup = registration.current?.email === user.email?.toLowerCase() ? registration.current : null;
      const business = await partnerAccount(firestore, user.uid, signup?.address ? {
        name: signup.displayName, address: signup.address, email: signup.email,
      } : undefined);
      if (!isCurrent()) return;
      setPartner(business);
      if (business) {
        setProfile(null);
        setProfileError(null);
        setIsAdmin(false);
        if (signup) {
          registration.current = null;
          void sendEmailVerification(user).catch(() => {
            if (auth.currentUser === user) setVerificationFailed(true);
          });
        }
        return;
      }
      let loaded = signup ? null : await getUserProfile(user.uid);
      if (!isCurrent()) return;
      if (!loaded) {
        if (!user.email) throw new Error('Missing account email.');
        loaded = await ensureUserProfile(firestore, user.uid, user.email, signup?.displayName ?? user.displayName);
      }
      if (!isCurrent()) return;
      const admin = roleVerified || await checkIsAdmin(user.uid).catch(() => false);
      if (!isCurrent()) return;
      setProfile(loaded);
      setProfileError(null);
      setIsAdmin(admin);

      if (signup && registration.current === signup) {
        registration.current = null;
        // Email delivery is independent of the completed Firestore transaction.
        void sendEmailVerification(user).catch(() => {
          if (auth.currentUser === user) setVerificationFailed(true);
        });
      }
    } catch {
      if (!isCurrent()) return;
      setProfile(null);
      setIsAdmin(false);
      setProfileError('Could not load your profile. Check your connection and try again.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const adminCheck = pendingAdminLogin.current;
      let roleVerified = false;
      if (user && adminCheck) {
        try {
          roleVerified = (await adminCheck) === user.uid;
        } catch {
          return;
        }
        if (!roleVerified) return;
      }
      if (!active || auth.currentUser !== user) return;
      setFirebaseUser(user);
      setEmailVerified(user?.emailVerified ?? false);
      setVerificationFailed(false);
      if (!user) {
        ++loadVersion.current;
        setPartner(null);
        registration.current = null;
        setProfile(null);
        setIsAdmin(false);
        setProfileError(null);
        setAccountSuspended(false);
        setInitializing(false);
        return;
      }
      setInitializing(true);
      await loadProfile(user, roleVerified);
      if (active && auth.currentUser === user) setInitializing(false);
    });
    return () => {
      active = false;
      ++loadVersion.current;
      unsubscribe();
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) await loadProfile(firebaseUser);
  }, [firebaseUser, loadProfile]);

  const retryProfile = useCallback(async () => {
    if (!firebaseUser) return;
    setInitializing(true);
    await loadProfile(firebaseUser);
    if (auth.currentUser === firebaseUser) setInitializing(false);
  }, [firebaseUser, loadProfile]);

  const register = useCallback(
    async (email: string, password: string, displayName: string, address?: string) => {
      // Firebase can notify the observer before account creation resolves.
      // Only that observer creates the profile, including on a later retry.
      const signup = { email: email.trim().toLowerCase(), displayName: displayName.trim(), address: address?.trim() };
      registration.current = signup;
      try {
        const { user } = await createUserWithEmailAndPassword(auth, signup.email, password);
        // Firestore owns the visible name. Keep a recovery copy in Auth when possible.
        void updateProfile(user, { displayName: signup.displayName }).catch(() => undefined);
      } catch (error) {
        if (registration.current === signup) registration.current = null;
        throw error;
      }
    },
    []
  );

  const login = useCallback(async (identifier: string, password: string) => {
    const normalized = identifier.trim().toLowerCase();
    if (normalized !== ADMIN_USERNAME) {
      await signInWithEmailAndPassword(auth, normalized, password);
      return;
    }
    if (!adminLoginEmail) throw adminLoginError('admin-login/not-configured');

    const approval = signInWithEmailAndPassword(auth, adminLoginEmail, password).then(async ({ user }) => {
      try {
        if (!await checkIsAdmin(user.uid, 'server')) {
          throw adminLoginError('admin-login/not-authorized');
        }
        return user.uid;
      } catch (error) {
        await firebaseSignOut(auth);
        throw error;
      }
    });
    pendingAdminLogin.current = approval;
    try {
      await approval;
    } finally {
      if (pendingAdminLogin.current === approval) pendingAdminLogin.current = null;
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    if (!firebaseUser) throw new Error('Please log in again before requesting a verification email.');
    await sendEmailVerification(firebaseUser);
    if (auth.currentUser === firebaseUser) setVerificationFailed(false);
  }, [firebaseUser]);

  const refreshEmailVerification = useCallback(async () => {
    if (!firebaseUser) throw new Error('Please log in again before checking verification.');
    await firebaseUser.reload();
    if (auth.currentUser?.uid !== firebaseUser.uid) throw new Error('The signed-in account changed.');
    const verified = auth.currentUser.emailVerified;
    if (verified) await firebaseUser.getIdToken(true);
    setEmailVerified(verified);
    if (verified) setVerificationFailed(false);
    return verified;
  }, [firebaseUser]);

  const logout = useCallback(async () => {
    const uid = auth.currentUser?.uid;
    if (uid) await clearPhoneAlerts(uid);
    await firebaseSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{ firebaseUser, profile, partner, phoneAlerts, initializing, isAdmin, accountSuspended, emailVerified, verificationFailed, profileError, refreshProfile, retryProfile, register, login, resetPassword, sendVerificationEmail, refreshEmailVerification, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
