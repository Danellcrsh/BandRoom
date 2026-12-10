import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      const demo = localStorage.getItem('bandroom-demo-user');
      if (demo) {
        setUser(JSON.parse(demo));
        setDemoMode(true);
      }
      setLoading(false);
      return undefined;
    }

    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) console.error('Error al recuperar la sesión:', error.message);
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setDemoMode(false);
    });

    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function signIn(email, password) {
    if (!supabase) throw new Error('Configura Supabase para usar cuentas reales.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async function signUp(email, password, fullName) {
    if (!supabase) throw new Error('Configura Supabase para crear una cuenta real.');
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } }
    });
    if (error) throw error;
  }

  async function signInWithGoogle() {
    if (!supabase) throw new Error('Configura Supabase y Google OAuth para continuar.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    });
    if (error) throw error;
  }

  async function resetPassword(email) {
    if (!supabase) throw new Error('Configura Supabase para recuperar contraseñas.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/`
    });
    if (error) throw error;
  }

  async function signOut() {
    if (demoMode) {
      localStorage.removeItem('bandroom-demo-user');
      setUser(null);
      setDemoMode(false);
      return;
    }
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
  }

  function enterDemo() {
    const demoUser = {
      id: 'demo-user',
      email: 'musico@bandroom.local',
      user_metadata: { full_name: 'Músico Demo' }
    };
    localStorage.setItem('bandroom-demo-user', JSON.stringify(demoUser));
    setUser(demoUser);
    setSession(null);
    setDemoMode(true);
  }

  const value = useMemo(() => ({
    user, session, loading, demoMode, signIn, signUp, signInWithGoogle,
    resetPassword, signOut, enterDemo, isSupabaseConfigured
  }), [user, session, loading, demoMode]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return context;
}
