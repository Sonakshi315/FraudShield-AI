import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function LoginPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('Fraud Risk Analyst');
  const [organization, setOrganization] = useState('FraudShield Risk Operations');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        pushToast('Signed in to FraudShield AI', 'success');
      } else {
        await register({ email, password, full_name: fullName, role, organization });
        pushToast('Analyst account created', 'success');
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setMode('login');
    setEmail('analyst@fraudshield.ai');
    setPassword('FraudShield2026!');
    setError(null);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F8FA]">
      {/* Institutional Left Column */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B1220] text-slate-200 p-10 border-r border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-600 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white tracking-tight">FraudShield AI</div>
              <div className="text-[11px] text-slate-400">Institutional Risk Intelligence</div>
            </div>
          </div>

          <div className="mt-16 max-w-md">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
              Payment Surveillance &amp; Explainability
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white leading-snug">
              Real-time card anomaly scoring with auditable SHAP attribution.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Monitor high-velocity card authorizations, investigate borderline PCA anomalies, and
              review model risk drivers in an environment built for financial risk teams.
            </p>
          </div>
        </div>

        <div className="space-y-4 border-t border-slate-800 pt-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] text-slate-400">Training Corpus</div>
              <div className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                284,807 Transactions
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Explainability Layer</div>
              <div className="mt-0.5 text-sm font-semibold text-white">SHAP TreeExplainer</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Authorized personnel only. All risk scoring decisions and analyst overrides are logged.
          </p>
        </div>
      </div>

      {/* Auth Form Column */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2 lg:hidden mb-6">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-blue-600 text-white">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold text-slate-900">FraudShield AI</span>
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {mode === 'login' ? 'Sign in to Console' : 'Register Analyst Account'}
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {mode === 'login'
                    ? 'Enter your analyst credentials to access risk telemetry.'
                    : 'Provision a new analyst seat in FraudShield Risk Operations.'}
                </p>
              </div>
              <Lock className="h-4 w-4 text-slate-400" />
            </div>

            {/* Mode Switcher */}
            <div className="mt-4 grid grid-cols-2 rounded-md bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded py-1.5 transition-colors ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded py-1.5 transition-colors ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="fullName">
                      Full Name
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Marcus Chen"
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="role">
                        Role
                      </label>
                      <input
                        id="role"
                        type="text"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="org">
                        Team / Unit
                      </label>
                      <input
                        id="org"
                        type="text"
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="email">
                  Work Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="analyst@fraudshield.ai"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0B1220] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                  ? 'Sign In to Workspace'
                  : 'Register & Continue'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </form>

            {mode === 'login' && (
              <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-slate-700">
                      Demo Analyst Account (Evaluation)
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      analyst@fraudshield.ai / FraudShield2026!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fillDemoCredentials}
                    className="shrink-0 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Fill Credentials
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
