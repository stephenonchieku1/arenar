'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Building2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  KeyRound,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { prefetchUserData } from '../lib/preloadService';
import { LoginBackgroundArtwork } from './LoginBackgroundArtwork';

export default function LoginPageContent() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [mounted, setMounted] = useState(false);

  // Form Modes: signIn, signUp, forgotPassword
  const [mode, setMode] = useState<'signIn' | 'signUp' | 'forgot'>('signIn');

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreePolicy, setAgreePolicy] = useState(true);
  const [rememberMe, setRememberMe] = useState(true);

  // UI State
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Prefetch dashboard / properties
  useEffect(() => {
    try {
      router.prefetch('/properties');
      router.prefetch('/dashboard');
    } catch {}
  }, [router]);

  // Handle existing session
  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('apatma_logout_reason');
    }
    const isPreview = typeof window !== 'undefined' && window.location.search.includes('preview=true');
    if (user && !authLoading && !isPreview) {
      router.replace('/properties');
    }
  }, [user, authLoading, router]);

  // Social Auth Handlers
  const handleOAuthSignIn = async (provider: 'google' = 'google') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setOauthLoading(provider);

    try {
      const redirectUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/properties`
          : 'https://apatma.vercel.app/properties';

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: redirectUrl,
        },
      });

      if (error) throw error;
    } catch (err: any) {
      console.error('OAuth error:', err);
      setErrorMsg(
        err.message ||
          `${provider.toUpperCase()} authentication is not configured in this Supabase instance yet. Please use email & password.`
      );
      setOauthLoading(null);
    }
  };

  // Credentials Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      if (mode === 'forgot') {
        if (!email.trim()) {
          setErrorMsg('Please enter your email address to reset password.');
          setLoading(false);
          return;
        }
        const redirectUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/login`
            : 'https://apatma.vercel.app/login';
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: redirectUrl,
        });
        if (error) throw error;
        setSuccessMsg('Password reset link sent to your email address!');
      } else if (mode === 'signUp') {
        if (!email.trim() || !password) {
          setErrorMsg('Please provide both email and password.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters long.');
          setLoading(false);
          return;
        }
        if (!agreePolicy) {
          setErrorMsg('Please agree with the Privacy Policy to create an account.');
          setLoading(false);
          return;
        }

        const redirectUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/properties`
            : 'https://apatma.vercel.app/properties';
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: redirectUrl,
            data: {
              full_name: fullName.trim() || 'Property Manager',
            },
          },
        });

        if (error) throw error;

        if (data?.session) {
          setSuccessMsg('Account created successfully! Redirecting...');
          prefetchUserData(data.session).catch(() => {});
          setTimeout(() => router.push('/properties'), 800);
        } else {
          setSuccessMsg('Account created! Please check your email for confirmation.');
        }
      } else {
        // Sign In
        if (!email.trim() || !password) {
          setErrorMsg('Please enter both email and password.');
          setLoading(false);
          return;
        }

        const signInPromise = supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        const timeoutPromise = new Promise<{ data: any; error: any }>((_, reject) =>
          setTimeout(
            () => reject(new Error('Connection timed out. Remote Supabase server is not responding.')),
            9000
          )
        );

        const { data, error } = await Promise.race([signInPromise, timeoutPromise]);

        if (error) {
          if (
            error.message?.includes('Email not confirmed') ||
            (error as any).code === 'email_not_confirmed'
          ) {
            setErrorMsg(`Email not confirmed yet! Please check ${email.trim()} inbox.`);
          } else if (
            error.message?.includes('Invalid login credentials') ||
            (error as any).code === 'invalid_credentials'
          ) {
            setErrorMsg('Invalid email or password. Please check your credentials.');
          } else {
            throw error;
          }
        } else {
          setSuccessMsg('Signed in successfully! Redirecting to properties portfolio...');
          await prefetchUserData(data?.session).catch(() => {});
          router.push('/properties');
        }
      }
    } catch (err: any) {
      console.error('Auth Error:', err);
      const msg = err.message || 'An authentication error occurred.';
      if (msg.includes('Invalid login credentials')) {
        setErrorMsg('Invalid email or password. Please check your credentials.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const isPreview = typeof window !== 'undefined' && window.location.search.includes('preview=true');
  if (mounted && user && !isPreview) {
    return (
      <div className="min-h-screen bg-[#111c44] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-white p-2 flex items-center justify-center shadow-lg border border-slate-200">
            <img src="/logo-centered.png" alt="Apatma Logo" className="w-full h-full object-contain animate-pulse" />
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-300 font-semibold">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <span>Redirecting to portfolio...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#111c44] text-white flex flex-col justify-between relative overflow-hidden font-sans select-none">
      {/* =========================================================================
          BACKGROUND ARTWORK: Creative Tim / Notus Curved Circuit Neon Lines
         ========================================================================= */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="none"
        viewBox="0 0 1440 900"
      >
        <defs>
          <filter id="neon-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* TOP CENTER ORANGE ARCH LOOP */}
        <path
          d="M620,0 C620,60 650,70 720,70 C790,70 820,60 820,0"
          fill="none"
          stroke="#ff5722"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* LEFT SIDE ABSTRACT CIRCUIT LOOPS */}
        {/* Cyan Large Outer Loop */}
        <path
          d="M-20,230 C120,230 240,200 240,80 C240,-40 120,-70 -20,-70"
          fill="none"
          stroke="#00d2ff"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M30,120 L30,460 C30,580 90,620 90,620"
          fill="none"
          stroke="#00e676"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx="130" cy="230" r="50" fill="none" stroke="#00e676" strokeWidth="14" />
        <path
          d="M90,350 L90,600 C90,630 60,630 30,610 C0,590 0,530 0,530"
          fill="none"
          stroke="#ff5722"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M130,350 C180,350 280,380 280,480 C280,500 270,520 250,520 C230,520 220,500 220,480 C220,410 160,370 130,370"
          fill="none"
          stroke="#00e676"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* Bottom Left Teal and Green Hooks */}
        <path
          d="M-20,800 C40,800 100,770 100,700 C100,680 90,670 70,670 C50,670 40,680 40,700 L40,920"
          fill="none"
          stroke="#00d2ff"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M100,700 L100,920"
          fill="none"
          stroke="#00e676"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M150,900 C150,870 160,860 180,860 C200,860 210,870 210,900 L210,930"
          fill="none"
          stroke="#00d2ff"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* RIGHT SIDE ABSTRACT CIRCUIT LOOPS */}
        {/* Coral Orange Top Hook */}
        <path
          d="M1440,100 C1380,100 1340,120 1340,180 L1340,240"
          fill="none"
          stroke="#ff5722"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Hot Pink Curve */}
        <path
          d="M1440,320 C1380,320 1220,350 1220,280 C1220,240 1250,230 1280,230 C1320,230 1360,250 1400,320"
          fill="none"
          stroke="#f43f5e"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Coral Loop into Mint Hook */}
        <path
          d="M1460,380 C1360,380 1240,430 1240,550 L1460,550"
          fill="none"
          stroke="#ff5722"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M1160,560 L1440,560 C1460,560 1480,590 1480,640 L1480,720"
          fill="none"
          stroke="#00e676"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M1440,640 C1360,640 1340,680 1340,750 C1340,790 1360,820 1400,820 L1460,820"
          fill="none"
          stroke="#00d2ff"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M1440,800 C1380,800 1350,820 1350,860 C1350,890 1370,910 1410,910 L1460,910"
          fill="none"
          stroke="#00e676"
          strokeWidth="12"
          strokeLinecap="round"
        />
      </svg>

      {/* =========================================================================
          TOP NAVBAR
         ========================================================================= */}
      <nav className="relative z-10 w-full px-6 sm:px-12 py-5 flex items-center justify-between text-xs font-bold tracking-wider uppercase">
        {/* Brand / Logo */}
        <Link
          href="/properties"
          className="flex items-center gap-2.5 text-white hover:text-sky-300 transition-colors font-extrabold text-sm tracking-widest uppercase"
        >
          <div className="w-8 h-8 rounded-xl bg-white p-1 flex items-center justify-center shadow-xs border border-white/20 shrink-0">
            <img src="/logo-centered.png" alt="Apatma Logo" className="w-full h-full object-contain" />
          </div>
          <span>APATMA WEB</span>
        </Link>

        {/* Theme Toggle */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="text-slate-300 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            title={isDark ? 'Switch Theme' : 'Toggle Theme'}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </nav>

      {/* =========================================================================
          CENTER AUTH CARD
         ========================================================================= */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-[420px] bg-[#e2e8f0] text-slate-800 rounded-xl shadow-2xl p-6 sm:p-8 space-y-6">
          {/* Top Title: Sign In / Sign Up with */}
          <div className="text-center">
            {/* Brand Logo */}
            <div className="flex justify-center mb-3">
              <div className="w-24 h-16 rounded-2xl bg-white p-1.5 flex items-center justify-center shadow-xs hover:scale-105 transition-transform">
                <img src="/logo-tight.png" alt="Apatma Logo" className="h-full w-auto object-contain" />
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {mode === 'signUp' ? 'Sign up with' : 'Sign in with'}
            </p>

            {/* Social Auth (Google) */}
            <div className="mt-3">
              {/* Google */}
              <button
                type="button"
                onClick={() => handleOAuthSignIn('google')}
                disabled={Boolean(oauthLoading)}
                className="w-full bg-white hover:bg-slate-50 border border-slate-300/60 rounded-md py-2.5 px-3 text-xs font-bold text-slate-700 uppercase tracking-wider shadow-xs hover:shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {oauthLoading === 'google' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                )}
                <span>GOOGLE</span>
              </button>
            </div>
          </div>

          {/* Divider: Or sign in / up with credentials */}
          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-300"></div>
            <span className="flex-shrink mx-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              {mode === 'signUp'
                ? 'Or sign up with credentials'
                : mode === 'forgot'
                ? 'Reset your password'
                : 'Or sign in with credentials'}
            </span>
            <div className="flex-grow border-t border-slate-300"></div>
          </div>

          {/* Feedback Alerts */}
          {errorMsg && (
            <div className="p-3 text-xs rounded-md bg-rose-500/10 border border-rose-500/30 text-rose-700 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 text-xs rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* NAME Field (shown in Sign Up mode) */}
            {mode === 'signUp' && (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1.5 uppercase tracking-wider">
                  Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-transparent shadow-xs text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 transition-all"
                />
              </div>
            )}

            {/* EMAIL Field */}
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1.5 uppercase tracking-wider">
                Email
              </label>
              <input
                type="email"
                required
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md bg-white border border-transparent shadow-xs text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 transition-all"
              />
            </div>

            {/* PASSWORD Field (hidden in Forgot mode) */}
            {mode !== 'forgot' && (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1.5 uppercase tracking-wider">
                  Password
                </label>
                <input
                  type="password"
                  required
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md bg-white border border-transparent shadow-xs text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400 transition-all"
                />
              </div>
            )}

            {/* Checkbox */}
            {mode === 'signUp' ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  id="privacy-policy"
                  type="checkbox"
                  checked={agreePolicy}
                  onChange={(e) => setAgreePolicy(e.target.checked)}
                  className="w-4 h-4 rounded text-slate-800 focus:ring-slate-400 border-slate-300 cursor-pointer"
                />
                <label htmlFor="privacy-policy" className="text-xs font-semibold text-slate-600 cursor-pointer">
                  I agree with the{' '}
                  <span className="text-sky-600 hover:underline">Privacy Policy</span>
                </label>
              </div>
            ) : mode === 'signIn' ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  id="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-slate-800 focus:ring-slate-400 border-slate-300 cursor-pointer"
                />
                <label htmlFor="remember-me" className="text-xs font-semibold text-slate-600 cursor-pointer">
                  Remember me
                </label>
              </div>
            ) : null}

            {/* Dark Action Button: CREATE ACCOUNT / SIGN IN */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-4 py-3 px-4 rounded-md bg-[#1e293b] hover:bg-slate-900 text-white font-extrabold text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : mode === 'signUp' ? (
                <span>CREATE ACCOUNT</span>
              ) : mode === 'forgot' ? (
                <span>SEND RESET LINK</span>
              ) : (
                <span>SIGN IN</span>
              )}
            </button>
          </form>
        </div>

        {/* Links below the card */}
        <div className="w-full max-w-[420px] mt-4 flex items-center justify-between text-xs font-bold text-slate-400 px-1">
          {mode === 'signUp' ? (
            <button
              type="button"
              onClick={() => {
                setMode('signIn');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Already have an account? Sign in
            </button>
          ) : mode === 'forgot' ? (
            <button
              type="button"
              onClick={() => {
                setMode('signIn');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              ← Back to Sign in
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signUp');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Create new account
              </button>
            </>
          )}
        </div>
      </main>

      {/* =========================================================================
          BOTTOM FOOTER: Creative Tim / Notus Style
         ========================================================================= */}
      <footer className="relative z-10 w-full px-6 sm:px-12 py-6 border-t border-slate-700/40 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-semibold text-slate-400">
        <div>
          <span>Copyright © 2026 </span>
          <span className="text-white font-bold">Apatma Properties</span>
        </div>
        <div className="flex items-center gap-6 text-[11px] uppercase tracking-wider">
          <Link href="/properties" className="hover:text-white transition-colors">
            Apatma
          </Link>
          <Link href="/properties" className="hover:text-white transition-colors">
            About Us
          </Link>
          <Link href="/properties" className="hover:text-white transition-colors">
            Blog
          </Link>
          <span className="text-slate-500">MIT LICENSE</span>
        </div>
      </footer>
    </div>
  );
}
