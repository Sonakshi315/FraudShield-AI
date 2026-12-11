import React, { useEffect, useState } from 'react';
import { Database, KeyRound, Sliders, UserCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { RiskThresholds } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LoadingState } from '../components/LoadingState';

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [role, setRole] = useState(user?.role || '');
  const [organization, setOrganization] = useState(user?.organization || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [thresholds, setThresholds] = useState<RiskThresholds | null>(null);
  const [medThr, setMedThr] = useState('0.35');
  const [highThr, setHighThr] = useState('0.70');
  const [critThr, setCritThr] = useState('0.90');
  const [confirmThresholdOpen, setConfirmThresholdOpen] = useState(false);
  const [savingThresholds, setSavingThresholds] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setRole(user.role);
      setOrganization(user.organization);
    }
  }, [user]);

  useEffect(() => {
    api
      .getThresholds()
      .then((res) => {
        setThresholds(res);
        setMedThr(String(res.medium_risk_threshold));
        setHighThr(String(res.high_risk_threshold));
        setCritThr(String(res.critical_risk_threshold));
      })
      .catch(() => {});
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile({ full_name: fullName, role, organization });
      await refreshUser();
      pushToast('Analyst profile updated', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Profile update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      pushToast('Password changed successfully', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Password change failed', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const saveThresholds = async () => {
    setSavingThresholds(true);
    try {
      const updated = await api.updateThresholds({
        medium_risk_threshold: parseFloat(medThr),
        high_risk_threshold: parseFloat(highThr),
        critical_risk_threshold: parseFloat(critThr),
      });
      setThresholds(updated);
      setConfirmThresholdOpen(false);
      pushToast('Risk scoring thresholds updated', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Threshold update failed', 'error');
    } finally {
      setSavingThresholds(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Analyst Profile */}
      <form onSubmit={handleProfileSave} className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <UserCheck className="h-4 w-4 text-blue-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Analyst Profile</h2>
            <p className="text-[11px] text-slate-500">
              Identity displayed on transaction review audit logs ({user?.email})
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-role" className="block text-xs font-medium text-slate-700 mb-1">
              Role
            </label>
            <input
              id="prof-role"
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-org" className="block text-xs font-medium text-slate-700 mb-1">
              Organization
            </label>
            <input
              id="prof-org"
              type="text"
              required
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-md bg-[#0B1220] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Update Profile'}
          </button>
        </div>
      </form>

      {/* Risk Threshold Configuration */}
      <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Sliders className="h-4 w-4 text-blue-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Risk Tier &amp; Alert Thresholds</h2>
            <p className="text-[11px] text-slate-500">
              Probability cutoffs controlling Medium, High, and Critical classification and automatic alerts
            </p>
          </div>
        </div>

        {!thresholds ? (
          <LoadingState label="Loading risk engine configuration..." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="thr-med" className="block text-xs font-medium text-slate-700 mb-1">
                  Medium Risk Cutoff
                </label>
                <input
                  id="thr-med"
                  type="number"
                  step="0.01"
                  min={0.1}
                  max={0.6}
                  value={medThr}
                  onChange={(e) => setMedThr(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="thr-high" className="block text-xs font-medium text-slate-700 mb-1">
                  High Risk Cutoff
                </label>
                <input
                  id="thr-high"
                  type="number"
                  step="0.01"
                  min={0.4}
                  max={0.9}
                  value={highThr}
                  onChange={(e) => setHighThr(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="thr-crit" className="block text-xs font-medium text-slate-700 mb-1">
                  Critical Risk Cutoff
                </label>
                <input
                  id="thr-crit"
                  type="number"
                  step="0.01"
                  min={0.75}
                  max={0.99}
                  value={critThr}
                  onChange={(e) => setCritThr(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono">
                <Database className="h-3.5 w-3.5 text-slate-400" />
                <span>DB: {thresholds.database_dialect}</span>
                <span>|</span>
                <span>Model: {thresholds.model_name} ({thresholds.model_version})</span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmThresholdOpen(true)}
                className="rounded-md bg-[#0B1220] px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Apply Thresholds
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Password Update */}
      <form onSubmit={handlePasswordChange} className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="h-4 w-4 text-slate-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Security Credentials</h2>
            <p className="text-[11px] text-slate-500">Rotate your analyst password (minimum 6 characters)</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cur-pass" className="block text-xs font-medium text-slate-700 mb-1">
              Current Password
            </label>
            <input
              id="cur-pass"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="new-pass" className="block text-xs font-medium text-slate-700 mb-1">
              New Password
            </label>
            <input
              id="new-pass"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {savingPassword ? 'Updating...' : 'Change Password'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmThresholdOpen}
        title="Update Risk Scoring Thresholds?"
        description={`Future real-time predictions will classify Medium >= ${medThr}, High >= ${highThr}, and Critical >= ${critThr}.`}
        confirmLabel="Save Thresholds"
        loading={savingThresholds}
        onConfirm={saveThresholds}
        onCancel={() => setConfirmThresholdOpen(false)}
      />
    </div>
  );
}
