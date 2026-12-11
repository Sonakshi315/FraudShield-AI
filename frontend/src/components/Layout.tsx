import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Cpu,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Menu,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

interface NavSection {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }>;
}

export function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);

  useEffect(() => {
    let active = true;
    api
      .listAlerts({ read_filter: 'unread' })
      .then((res) => {
        if (active) setUnreadAlerts(res.unread_count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const sections: NavSection[] = [
    {
      label: 'Operations',
      items: [
        { to: '/dashboard', label: 'Executive Overview', icon: LayoutDashboard },
        { to: '/transactions', label: 'Transactions', icon: ListFilter },
        { to: '/simulator', label: 'Prediction Simulator', icon: SlidersHorizontal },
        { to: '/alerts', label: 'Alerts', icon: Bell, badge: unreadAlerts > 0 ? unreadAlerts : undefined },
      ],
    },
    {
      label: 'Risk Intelligence',
      items: [
        { to: '/analytics', label: 'Fraud Analytics', icon: BarChart3 },
        { to: '/explainability', label: 'Explainable AI', icon: Scale },
        { to: '/models', label: 'Model Performance', icon: Cpu },
      ],
    },
    {
      label: 'Governance',
      items: [{ to: '/settings', label: 'Settings & Profile', icon: Settings }],
    },
  ];

  const pageTitleMap: Record<string, string> = {
    '/dashboard': 'Executive Risk Dashboard',
    '/transactions': 'Transaction Monitoring',
    '/simulator': 'Fraud Prediction Simulator',
    '/analytics': 'Fraud Analytics Workspace',
    '/explainability': 'Explainable AI (SHAP)',
    '/models': 'ML Model Performance & Audit',
    '/alerts': 'Alert Management',
    '/settings': 'Settings & Analyst Profile',
  };

  const pageTitle = location.pathname.startsWith('/transactions/')
    ? 'Transaction Investigation'
    : pageTitleMap[location.pathname] || 'FraudShield AI';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B1220] text-slate-300 border-r border-slate-800">
      <div className="flex h-14 items-center gap-2.5 px-4 border-b border-slate-800/90">
        <div className="flex h-7 w-7 items-center justify-center rounded bg-blue-600 text-white">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold tracking-tight text-white">FraudShield AI</div>
          <div className="text-[10px] font-medium text-slate-400">Risk Operations Platform</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {sections.map((sec) => (
          <div key={sec.label}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {sec.label}
            </div>
            <div className="space-y-0.5">
              {sec.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#17233A] text-white border border-slate-700/70'
                          : 'text-slate-300 hover:bg-[#111A2E] hover:text-white border border-transparent'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-slate-400" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span className="rounded bg-red-600/90 px-1.5 py-0.2 text-[10px] font-semibold text-white tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <div className="flex items-center justify-between gap-2 rounded-md bg-[#111A2E] px-2.5 py-2 border border-slate-800">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{user?.full_name}</p>
            <p className="truncate text-[11px] text-slate-400">{user?.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-50 w-60 h-full">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            className="relative z-50 m-3 h-8 w-8 rounded-md bg-white text-slate-700 flex items-center justify-center shadow"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900 tracking-tight">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              <span>Scoring Engine Active</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/alerts')}
              className="relative rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="View alerts"
            >
              <Bell className="h-4 w-4" />
              {unreadAlerts > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white tabular-nums">
                  {unreadAlerts > 99 ? '99+' : unreadAlerts}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
