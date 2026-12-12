import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { arrayUnion, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import type { UsuarioProfile } from '../types/domain';

interface AuthContextValue {
  user: UsuarioProfile | null;
  loading: boolean;
  isDemoAuth: boolean;
  signInWithGoogle: (whatsappFallback?: string) => Promise<UsuarioProfile>;
  signInWithEmail: (email: string, password: string) => Promise<UsuarioProfile>;
  registerWithEmail: (params: {
    nome: string;
    email: string;
    password: string;
    whatsapp: string;
  }) => Promise<UsuarioProfile>;
  updateWhatsapp: (whatsapp: string) => Promise<void>;
  saveUserFcmToken: (token: string) => Promise<void>;
  signInDemoUser: (params: {
    uid: string;
    nome: string;
    email: string;
    whatsapp: string;
  }) => UsuarioProfile;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function loadOrCreateUserProfile(
  uid: string,
  fallbackNome: string,
  fallbackEmail: string,
  fallbackWhatsapp = ''
): Promise<UsuarioProfile> {
  if (!db) {
    return {
      uid,
      nome: fallbackNome || 'Cliente',
      email: fallbackEmail,
      whatsapp: fallbackWhatsapp,
      fcmTokens: [],
    };
  }

  const ref = doc(db, 'usuarios', uid);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    const data = snap.data() as Partial<UsuarioProfile>;
    const profile: UsuarioProfile = {
      uid,
      nome: data.nome || fallbackNome || 'Cliente',
      email: data.email || fallbackEmail,
      whatsapp: data.whatsapp || fallbackWhatsapp,
      fcmTokens: Array.isArray(data.fcmTokens) ? data.fcmTokens : [],
    };
    if (!data.whatsapp && fallbackWhatsapp) {
      await updateDoc(ref, { whatsapp: fallbackWhatsapp });
      profile.whatsapp = fallbackWhatsapp;
    }
    return profile;
  }

  const novo: Omit<UsuarioProfile, 'uid'> = {
    nome: fallbackNome || 'Cliente',
    email: fallbackEmail,
    whatsapp: fallbackWhatsapp,
    fcmTokens: [],
  };
  await setDoc(ref, novo);
  return { uid, ...novo };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UsuarioProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await loadOrCreateUserProfile(
          fbUser.uid,
          fbUser.displayName || 'Cliente',
          fbUser.email || ''
        );
        setUser(profile);
      } catch {
        setUser({
          uid: fbUser.uid,
          nome: fbUser.displayName || 'Cliente',
          email: fbUser.email || '',
          whatsapp: '',
          fcmTokens: [],
        });
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async (whatsappFallback = ''): Promise<UsuarioProfile> => {
    if (!auth || !googleProvider) {
      throw new Error('Autenticação Firebase não configurada.');
    }
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await loadOrCreateUserProfile(
      cred.user.uid,
      cred.user.displayName || 'Cliente',
      cred.user.email || '',
      whatsappFallback
    );
    setUser(profile);
    return profile;
  };

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<UsuarioProfile> => {
    if (!auth) {
      throw new Error('Autenticação Firebase não configurada.');
    }
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await loadOrCreateUserProfile(
      cred.user.uid,
      cred.user.displayName || 'Cliente',
      cred.user.email || email.trim()
    );
    setUser(profile);
    return profile;
  };

  const registerWithEmail = async (params: {
    nome: string;
    email: string;
    password: string;
    whatsapp: string;
  }): Promise<UsuarioProfile> => {
    if (!auth) {
      throw new Error('Autenticação Firebase não configurada.');
    }
    const cred = await createUserWithEmailAndPassword(
      auth,
      params.email.trim(),
      params.password
    );
    await updateProfile(cred.user, { displayName: params.nome.trim() });

    const profile = await loadOrCreateUserProfile(
      cred.user.uid,
      params.nome.trim(),
      params.email.trim(),
      params.whatsapp.trim()
    );
    setUser(profile);
    return profile;
  };

  const updateWhatsapp = async (whatsapp: string): Promise<void> => {
    const clean = whatsapp.trim();
    if (!user) return;
    if (db && isFirebaseConfigured) {
      await setDoc(
        doc(db, 'usuarios', user.uid),
        { whatsapp: clean, nome: user.nome, email: user.email },
        { merge: true }
      );
    }
    setUser((prev) => (prev ? { ...prev, whatsapp: clean } : prev));
  };

  const saveUserFcmToken = async (token: string): Promise<void> => {
    if (!user || !token) return;
    if (db && isFirebaseConfigured) {
      await setDoc(
        doc(db, 'usuarios', user.uid),
        { fcmTokens: arrayUnion(token) },
        { merge: true }
      );
    }
    setUser((prev) => {
      if (!prev) return prev;
      if (prev.fcmTokens.includes(token)) return prev;
      return { ...prev, fcmTokens: [...prev.fcmTokens, token] };
    });
  };

  const signInDemoUser = (params: {
    uid: string;
    nome: string;
    email: string;
    whatsapp: string;
  }): UsuarioProfile => {
    const profile: UsuarioProfile = {
      uid: params.uid,
      nome: params.nome,
      email: params.email,
      whatsapp: params.whatsapp,
      fcmTokens: [],
    };
    setUser(profile);
    return profile;
  };

  const logout = async (): Promise<void> => {
    if (auth && isFirebaseConfigured) {
      await signOut(auth);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoAuth: !isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        updateWhatsapp,
        saveUserFcmToken,
        signInDemoUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
