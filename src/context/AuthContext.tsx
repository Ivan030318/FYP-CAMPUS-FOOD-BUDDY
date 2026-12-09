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
import { auth } from '../config/firebase';
import { createUserProfile, getUserProfile } from '../services/userService';
import { isAdmin as checkIsAdmin } from '../services/reportService';
import { getMySuspension } from '../services/suspensionService';
import type { UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  initializing: boolean;
  isAdmin: boolean;
  accountSuspended: boolean;
  emailVerified: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<void>;
  retryProfile: () => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accountSuspended, setAccountSuspended] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const pendingAdminLogin = useRef<Promise<string> | null>(null);

  const loadProfile = useCallback(async (uid: string, roleVerified = false) => {
    try {
      setProfileError(null);
      const p = await getUserProfile(uid);
      if (!p) throw new Error('Your account profile could not be found.');
      setProfile(p);
      try {
        setIsAdmin(roleVerified || await checkIsAdmin(uid));
      } catch {
        // If the role document is not available yet, keep the student app usable.
        setIsAdmin(false);
      }
    } catch {
      setProfile(null);
      setIsAdmin(false);
      setProfileError('Could not load your profile. Check your connection and try again.');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const adminCheck = pendingAdminLogin.current;
      let roleVerified = false;
      // Firebase emits the auth event before the admin role lookup finishes.
      if (user && adminCheck) {
        try {
          roleVerified = (await adminCheck) === user.uid && auth.currentUser?.uid === user.uid;
        } catch {
          return;
        }
        if (!roleVerified) return;
        setInitializing(true);
      }
      setFirebaseUser(user);
      try {
        if (user) {
          setEmailVerified(user.emailVerified);
          const suspension = await getMySuspension(user.uid);
          setAccountSuspended(Boolean(suspension));
          if (suspension) {
            setProfile(null);
            setProfileError(null);
            setIsAdmin(false);
          } else {
            await loadProfile(user.uid, roleVerified);
          }
        } else {
          setProfile(null);
          setIsAdmin(false);
          setProfileError(null);
          setAccountSuspended(false);
          setEmailVerified(false);
        }
      } finally {
        setInitializing(false);
      }
    });
    return unsubscribe;
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) await loadProfile(firebaseUser.uid);
  }, [firebaseUser, loadProfile]);

  const retryProfile = useCallback(async () => {
    if (firebaseUser) await loadProfile(firebaseUser.uid);
  }, [firebaseUser, loadProfile]);

  const register = useCallback(
    async (email: string, password: string, displayName: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      await updateProfile(credential.user, { displayName });
      await sendEmailVerification(credential.user);
      const created = await createUserProfile(credential.user.uid, {
        display_name: displayName,
        university_email: normalizedEmail,
      });
      setProfile(created);
      setIsAdmin(false);
      setAccountSuspended(false);
      setEmailVerified(false);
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
  }, [firebaseUser]);

  const refreshEmailVerification = useCallback(async () => {
    if (!firebaseUser) throw new Error('Please log in again before checking verification.');
    await firebaseUser.reload();
    if (auth.currentUser?.uid !== firebaseUser.uid) throw new Error('The signed-in account changed.');
    const verified = auth.currentUser.emailVerified;
    setEmailVerified(verified);
    return verified;
  }, [firebaseUser]);

  const logout = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{ firebaseUser, profile, initializing, isAdmin, accountSuspended, emailVerified, profileError, refreshProfile, retryProfile, register, login, resetPassword, sendVerificationEmail, refreshEmailVerification, logout }}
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
