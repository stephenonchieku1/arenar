'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  LayoutDashboard,
  Droplets,
  FileSpreadsheet,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Users,
  BarChart3,
  Home,
  CreditCard,
  Settings,
  FileText,
  Loader2,
  Headset,
  FileSignature,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useActiveProperty } from '../lib/useActiveProperty';

const SIDEBAR_COLLAPSED_KEY = 'apatma_sidebar_collapsed';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  exact: boolean;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

// Categorized navigation sections matching Material Tailwind React layout
const NAV_SECTIONS: NavSection[] = [
  {
    title: undefined,
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, exact: true },
      { label: 'Analytics', href: '/analytics', icon: BarChart3, exact: false },
      { label: 'Properties', href: '/properties', icon: Building2, exact: false },
      { label: 'Units', href: '/units', icon: Home, exact: false },
      { label: 'Tenants', href: '/tenants', icon: Users, exact: false },
      { label: 'Leases', href: '/leases', icon: FileSignature, exact: false },
      { label: 'Maintenance', href: '/maintenance', icon: Wrench, exact: false },
    ],
  },
  {
    title: 'FINANCE & BILLING',
    items: [
      { label: 'Invoices', href: '/invoices', icon: FileText, exact: false },
      { label: 'Payments', href: '/payments', icon: CreditCard, exact: false },
      { label: 'Water Bills', href: '/bills', icon: Droplets, exact: false },
      { label: 'Annual Ledger', href: '/annual-ledger', icon: FileSpreadsheet, exact: false },
    ],
  },
  {
    title: 'ACCOUNT & SETTINGS',
    items: [
      { label: 'Settings', href: '/settings', icon: Settings, exact: false },
      { label: 'Support', href: '/support', icon: Headset, exact: false },
    ],
  },
];

// Flattened items for prefetching
const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

export const Sidebar: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading: authLoading, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { activePropertyName } = useActiveProperty();

  // Default to open (collapsed = false) unless user explicitly toggled it off
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [signingOut, setSigningOut] = useState<boolean>(false);
  const [optimisticRoute, setOptimisticRoute] = useState<string | null>(null);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Eagerly warm up and prefetch all navigation routes on mount for zero-latency page transitions
  useEffect(() => {
    ALL_NAV_ITEMS.forEach((item) => {
      try {
        router.prefetch(item.href);
      } catch {}
    });
  }, [router]);

  // Load saved sidebar collapsed preference from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
        if (stored !== null) {
          setCollapsed(stored === 'true');
        }
      } catch {}
    }
  }, []);

  // Close mobile drawer and clear optimistic state when route transition completes
  useEffect(() => {
    setMobileOpen(false);
    setOptimisticRoute(null);
  }, [pathname]);

  // Public routes check: login, root (/), public invoice portal (/i/*)
  const isPublicRoute = useMemo(() => {
    if (!pathname) return true; // Prior to client mount/hydration, treat as public to avoid blocking
    if (pathname === '/' || pathname === '/login' || pathname.startsWith('/login')) return true;
    if (pathname.startsWith('/i/')) return true;
    return false;
  }, [pathname]);

  // Route Protection: Redirect unauthenticated or session-expired users to /login (only after auth check finishes)
  useEffect(() => {
    if (isPublicRoute) return;
    if (!authLoading && !user) {
      if (typeof window !== 'undefined' && !sessionStorage.getItem('apatma_logout_reason')) {
        sessionStorage.setItem('apatma_logout_reason', 'session_expired');
      }
      router.replace('/login');
    }
  }, [user, authLoading, isPublicRoute, router]);

  // Toggle collapsed state and persist to localStorage
  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    try {
      setSigningOut(true);
      await signOut();
      router.push('/');
    } catch {
      setSigningOut(false);
    }
  }, [signingOut, signOut, router]);

  // Prevent SSR/Client hydration mismatch: user is null during SSR ('User' / 'U').
  // Keep display aligned with SSR during the initial hydration pass and update once mounted.
  const userEmail = mounted && user?.email ? user.email : 'User';
  const userInitial = useMemo(() => userEmail.charAt(0).toUpperCase(), [userEmail]);

  // Use optimistic route if a transition is in progress for instant 0ms visual feedback
  const currentRoute = optimisticRoute ?? pathname ?? '';

  const isNavActive = useCallback(
    (href: string, exact: boolean) => {
      if (!currentRoute) return false;
      if (exact) return currentRoute === href;
      return currentRoute.startsWith(href);
    },
    [currentRoute]
  );

  const handleNavClick = useCallback((href: string) => {
    setOptimisticRoute(href);
    setMobileOpen(false);
  }, []);

  // Skip sidebar layout on login, root, and public tenant invoice portal pages (/i/*)
  if (isPublicRoute) {
    return <>{children}</>;
  }

  // Route Protection: Prevent flash of protected content only after mounting if user is unauthenticated
  if (mounted && !user && !authLoading) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 font-sans ${isDark ? 'bg-[#070b14] text-sky-400' : 'bg-slate-50 text-sky-600'}`}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shadow-md shadow-slate-900/10 border border-slate-200/80 dark:border-slate-700/80">
            <img src="/logo-centered.png" alt="Apatma Logo" className="w-full h-full object-contain animate-pulse" />
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Loader2 className="w-4 h-4 animate-spin text-slate-800 dark:text-slate-300" />
            <span className="text-slate-600 dark:text-slate-300">
              Redirecting to login...
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070b14] flex flex-col md:flex-row w-full font-sans">
      {/* ------------------------------------------------------------- */}
      {/* MOBILE TOP BAR (visible on screens < md) */}
      {/* ------------------------------------------------------------- */}
      <div className="md:hidden sticky top-0 z-40 bg-white/95 dark:bg-[#0b101d]/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-2.5 flex items-center justify-between">
        <Link href="/dashboard" prefetch={true} className="flex items-center min-w-0">
          <div className="h-12 w-36 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
            <img src="/logo-tight.png" alt="Apatma Logo" className="h-full w-auto object-contain" />
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all cursor-pointer shadow-2xs active:scale-95"
          aria-label="Toggle Navigation Menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* MOBILE OVERLAY BACKDROP */}
      {/* ------------------------------------------------------------- */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="md:hidden fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 animate-fade-in"
        />
      )}

      {/* ------------------------------------------------------------- */}
      {/* SIDEBAR NAVIGATION (Material Tailwind React Floating Card) */}
      {/* ------------------------------------------------------------- */}
      <aside
        className={`fixed md:sticky top-3 md:top-4 left-3 md:left-4 z-40 h-[calc(100vh-1.5rem)] md:h-[calc(100vh-2rem)] my-0 md:my-4 md:ml-4 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 shadow-xl shadow-slate-200/40 dark:shadow-none flex flex-col justify-between transition-all duration-300 ease-in-out shrink-0 ${
          collapsed ? 'md:w-20' : 'md:w-64'
        } ${
          mobileOpen
            ? 'w-72 translate-x-0'
            : '-translate-x-[120%] md:translate-x-0'
        }`}
      >
        {/* TOP BRAND HEADER (Prominent Logo Display) */}
        {(!collapsed || mobileOpen) ? (
          <div className="py-4 px-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <Link
              href="/dashboard"
              prefetch={true}
              onClick={() => setMobileOpen(false)}
              className="flex items-center min-w-0 flex-1 group"
              title="Apatma Dashboard"
            >
              <div className="w-full flex items-center justify-start bg-white rounded-2xl p-2 group-hover:scale-102 transition-transform">
                <img
                  src="/logo-tight.png"
                  alt="Apatma Logo"
                  className="h-16 sm:h-20 w-auto max-w-full object-contain"
                />
              </div>
            </Link>

            {/* Desktop Collapse Toggle */}
            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden md:flex p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all shrink-0 cursor-pointer active:scale-95"
              title="Collapse Sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="py-4 px-2 border-b border-slate-100 dark:border-slate-800/80 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              className="w-14 h-14 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer"
              title="Expand Sidebar"
            >
              <img src="/logo-tight.png" alt="Apatma Logo" className="w-full h-full object-contain" />
            </button>
          </div>
        )}

        {/* MIDDLE SECTION: SCROLLABLE NAVIGATION LINKS */}
        <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-4 py-4 space-y-1 scrollbar-none">
          {NAV_SECTIONS.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {section.title && (!collapsed || mobileOpen) && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-4 pt-4 pb-1.5 block">
                  {section.title}
                </span>
              )}
              {section.title && (collapsed && !mobileOpen) && (
                <div className="border-t border-slate-100 dark:border-slate-800 my-2" />
              )}

              {section.items.map((item) => {
                const active = isNavActive(item.href, item.exact);
                const IconComponent = item.icon;

                if (collapsed && !mobileOpen) {
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={true}
                      onPointerDown={() => setOptimisticRoute(item.href)}
                      onMouseEnter={() => {
                        try { router.prefetch(item.href); } catch {}
                      }}
                      onClick={() => handleNavClick(item.href)}
                      title={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`w-11 h-11 mx-auto rounded-xl flex items-center justify-center transition-all group relative cursor-pointer ${
                        active
                          ? 'bg-gradient-to-tr from-slate-900 to-slate-800 text-white shadow-md shadow-slate-900/20'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <IconComponent className={`w-5 h-5 shrink-0 ${active ? 'text-white' : 'group-hover:scale-105 transition-transform'}`} />
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onPointerDown={() => setOptimisticRoute(item.href)}
                    onMouseEnter={() => {
                      try { router.prefetch(item.href); } catch {}
                    }}
                    onClick={() => handleNavClick(item.href)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-4 px-4 py-3 rounded-xl capitalize text-sm transition-all group cursor-pointer ${
                      active
                        ? 'bg-gradient-to-tr from-slate-900 to-slate-800 text-white font-bold shadow-md shadow-slate-900/20 active:opacity-[0.85]'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <IconComponent className={`w-5 h-5 shrink-0 ${active ? 'text-white' : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* BOTTOM SECTION: USER PROFILE & ACTIONS (Material Tailwind Style) */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
          {/* User Profile */}
          {(!collapsed || mobileOpen) ? (
            <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
              <div
                className="w-8 h-8 rounded-lg bg-gradient-to-tr from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-700 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs"
                title={userEmail}
                suppressHydrationWarning
              >
                <span suppressHydrationWarning>{userInitial}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                  Manager
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={userEmail} suppressHydrationWarning>
                  {userEmail}
                </p>
              </div>
            </div>
          ) : (
            <div
              className="w-10 h-10 mx-auto rounded-xl bg-gradient-to-tr from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-700 text-white font-bold text-xs flex items-center justify-center shadow-xs shrink-0"
              title={userEmail}
              suppressHydrationWarning
            >
              <span suppressHydrationWarning>{userInitial}</span>
            </div>
          )}

          {/* Theme Toggle */}
          {(!collapsed || mobileOpen) ? (
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center gap-4 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all cursor-pointer"
              title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              suppressHydrationWarning
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-500 shrink-0" /> : <Moon className="w-4 h-4 text-slate-500 shrink-0" />}
              <span suppressHydrationWarning>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleTheme}
              className="w-10 h-10 mx-auto rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all cursor-pointer"
              title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              suppressHydrationWarning
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4" />}
            </button>
          )}

          {/* Sign Out */}
          {(!collapsed || mobileOpen) ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full flex items-center gap-4 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all cursor-pointer disabled:opacity-50"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-10 h-10 mx-auto rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-all cursor-pointer disabled:opacity-50"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 min-w-0 flex flex-col">{children}</main>
    </div>
  );
};
