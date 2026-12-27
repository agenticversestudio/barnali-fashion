"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  UserCheck,
  Lock,
  Plus,
  CheckCircle2,
  XCircle,
  Loader2,
  KeyRound,
  LogOut,
  X,
  Eye,
  EyeOff,
  AlertCircle,
} from "lucide-react";
import { usersApi } from "@/lib/api";
import { formatDate, errMsg } from "@/lib/utils";
import type { UserDto, Role } from "@/types/api";
import { useAuth } from "@/context/AuthContext";
import { notify, askConfirm, askMasterCode } from "@/lib/notify";

export default function StaffPage() {
  const router = useRouter();
  const { user: currentUser, isAdmin, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserDto | null>(null);

  // Create User Form State
  const [newName, setNewName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("staff");
  const [newPhone, setNewPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reset Password State
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.list();
      setUsers(res.users || []);
    } catch (err) {
      console.error("Failed to load users:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      router.replace("/crm/dashboard");
      return;
    }
    loadUsers();
  }, [authLoading, isAdmin, loadUsers, router]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newUsername || !newPassword) {
      notify("Name, username, and password are required.");
      return;
    }

    let code: string | undefined;
    if (newRole === "admin") {
      const c = await askMasterCode(`Make "${newUsername.trim()}" an ADMIN with full owner access? Enter your 4-digit code to confirm.`, "Create admin");
      if (!c) return;
      code = c;
    }
    setSubmitting(true);
    try {
      await usersApi.create({
        name: newName.trim(),
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
        phone: newPhone.trim() || undefined,
      }, code);

      setShowCreateModal(false);
      setNewName("");
      setNewUsername("");
      setNewPassword("");
      setNewPhone("");
      await loadUsers();
      notify("User account created successfully!");
    } catch (err) {
      notify(errMsg(err, "Failed to create user"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (user: UserDto) => {
    const action = user.active ? "disable" : "enable";
    if (!(await askConfirm(`Are you sure you want to ${action} user "${user.username}"?`))) return;

    try {
      await usersApi.update(user.id, { active: !user.active });
      await loadUsers();
    } catch (err) {
      notify(errMsg(err, `Failed to ${action} user`));
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    if (resetPasswordVal.length < 8) {
      setResetError("Password must be at least 8 characters long.");
      return;
    }

    const code = await askMasterCode(`Set a new password for "${selectedUser.username}"? They will be signed out everywhere. Enter your 4-digit code to confirm.`, "Set password");
    if (!code) return;
    setSubmitting(true);
    setResetError(null);
    try {
      const targetUsername = selectedUser.username;
      const isSelf = selectedUser.id === currentUser?.id;
      await usersApi.resetPassword(selectedUser.id, { password: resetPasswordVal }, code);
      setShowResetModal(false);
      setResetPasswordVal("");
      setShowResetPw(false);
      setSelectedUser(null);
      if (isSelf) {
        notify("Your password was updated. Please sign in with your new password.");
        router.push("/crm/login");
      } else {
        notify(`Password for ${targetUsername} updated successfully!`);
      }
    } catch (err) {
      const msg = errMsg(err, "Failed to reset password");
      setResetError(msg);
      notify(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutSessions = async (user: UserDto) => {
    if (!(await askConfirm(`Log out all active sessions for ${user.username}?`))) return;
    try {
      await usersApi.deleteSessions(user.id);
      notify(`All active sessions terminated for ${user.username}.`);
    } catch (err) {
      notify(errMsg(err, "Failed to terminate sessions"));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gold-dark font-semibold uppercase tracking-wider mb-1">
            <ShieldCheck className="w-4 h-4 text-plum" />
            <span>Role-Based Access Control (RBAC)</span>
          </div>
          <h1 className="text-2xl page-title">Staff &amp; Operator Accounts</h1>
          <p className="text-xs text-ink-soft mt-0.5">
            Manage authenticated user access, assign Admin vs Staff roles, and govern counter permissions.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-plum hover:bg-plum-dark text-white text-xs font-bold px-4 min-h-11 rounded-xl shadow-xs flex items-center gap-2 transition-all self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4 text-gold-light" />
            <span>Create Staff Account</span>
          </button>
        )}
      </div>

      {/* Staff Roster Cards */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-line-soft p-12 text-center text-xs text-ink-soft">
          <Loader2 className="w-6 h-6 animate-spin text-plum mx-auto mb-2" />
          Loading user accounts...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {users.map((u) => (
            <div
              key={u.id}
              className={`bg-white rounded-2xl border p-5 shadow-xs text-xs space-y-3 ${
                u.active ? "border-line-soft" : "border-rose-200 bg-rose-50/20 opacity-70"
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-ink text-sm">{u.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`font-mono font-bold text-[10px] px-2 py-0.5 rounded uppercase ${
                        u.role === "admin"
                          ? "bg-gold-soft text-plum border border-line"
                          : "bg-blue-50 text-blue-800 border border-blue-200"
                      }`}
                    >
                      {u.role}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        u.active ? "text-emerald-700 bg-emerald-50" : "text-rose-700 bg-rose-50"
                      }`}
                    >
                      {u.active ? "Active" : "Disabled"}
                    </span>
                  </div>
                </div>
                <span className="font-mono text-mute text-[10px]">@{u.username}</span>
              </div>

              <div className="text-ink-soft font-mono text-[11px]">
                {u.phone || "No phone registered"}
              </div>

              <div className="text-[10px] text-mute">
                Created: {formatDate(u.createdAt)}
              </div>

              {isAdmin && (
                <div className="pt-3 border-t border-line-soft flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      setSelectedUser(u);
                      setShowResetModal(true);
                    }}
                    className="flex items-center gap-1 text-plum hover:underline font-bold text-[11px] cursor-pointer min-h-11 px-2"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Reset Pass</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleLogoutSessions(u)}
                      className="text-mute hover:text-ink-soft min-h-11 min-w-11 inline-flex items-center justify-center"
                      title="Log out from all devices"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`text-[11px] font-bold px-3 min-h-11 rounded-md cursor-pointer ${
                        u.active
                          ? "text-rose-700 hover:bg-rose-50"
                          : "text-emerald-700 hover:bg-emerald-50"
                      }`}
                    >
                      {u.active ? "Disable" : "Enable"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Role & Permissions Explanation */}
      <div className="bg-white rounded-2xl border border-line-soft p-5 shadow-xs space-y-3">
        <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft">
          Role Permissions Matrix
        </div>

        <div className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="bg-gold-soft text-gold-dark font-bold uppercase text-[10px] border-b border-line-soft">
              <tr>
                <th className="py-2.5 px-4">Feature / Action Area</th>
                <th className="py-2.5 px-4 text-center">Admin (Owner)</th>
                <th className="py-2.5 px-4 text-center">Staff (Counter Operator)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">New Booking &amp; Quote Calculation</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Garment Handover &amp; Return Check-in</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Rack &amp; Shelf Location Management</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Daily Cash Drawer Closing Count</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Garment Purchase Cost &amp; Profit Visibility</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><XCircle className="w-4 h-4 text-mute mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Turnover &amp; Financial Analytics Reports</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><XCircle className="w-4 h-4 text-mute mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">User Creation &amp; Password Reset</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><XCircle className="w-4 h-4 text-mute mx-auto" /></td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-semibold text-ink">Google Sheets Sync &amp; Database Backups</td>
                <td className="py-2.5 px-4 text-center"><CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" /></td>
                <td className="py-2.5 px-4 text-center"><XCircle className="w-4 h-4 text-mute mx-auto" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60]">
          <div className="bg-surface rounded-2xl shadow-2xl border border-line max-w-md w-full p-5 text-xs animate-in fade-in zoom-in-95 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <div className="flex items-center gap-2 font-bold text-sm text-plum">
                <Plus className="w-4 h-4 text-gold" />
                <span>Create Staff User</span>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-mute hover:text-ink-soft cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pooja Das"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. pooja"
                    autoComplete="off"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                    Role *
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as Role)}
                    className="w-full p-2.5 bg-ivory border border-line rounded-xl font-bold"
                  >
                    <option value="staff">Staff (Counter)</option>
                    <option value="admin">Admin (Owner)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  Phone (Optional)
                </label>
                <input
                  type="tel" inputMode="tel"
                  placeholder="e.g. +91 9437199001"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full p-2.5 bg-ivory border border-line rounded-xl font-mono"
                />
              </div>

              <div className="pt-3 border-t border-line-soft flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-line rounded-xl font-semibold text-ink-soft cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-plum hover:bg-plum-dark disabled:opacity-50 text-white font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {showResetModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center px-3 sm:px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)] sm:pt-20 pb-[max(1.5rem,env(safe-area-inset-bottom))] z-[60]">
          <div className="bg-surface rounded-2xl shadow-2xl border border-line max-w-sm w-full p-5 text-xs animate-in fade-in zoom-in-95 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-line-soft">
              <div className="flex items-center gap-2 font-bold text-sm text-plum">
                <KeyRound className="w-4 h-4 text-gold" />
                <span>Reset Password</span>
              </div>
              <button
                onClick={() => {
                  setShowResetModal(false);
                  setSelectedUser(null);
                  setResetError(null);
                  setResetPasswordVal("");
                  setShowResetPw(false);
                }}
                className="text-mute hover:text-ink cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
              <p className="text-ink-soft">
                Enter a new password for <strong className="text-ink">{selectedUser.username}</strong> ({selectedUser.name}):
              </p>

              {resetError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{resetError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">
                  New Password *
                </label>
                <div className="relative">
                  <input
                    type={showResetPw ? "text" : "password"}
                    required
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    minLength={8}
                    value={resetPasswordVal}
                    onChange={(e) => {
                      setResetPasswordVal(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    className="w-full p-2.5 pr-10 bg-subtle border border-line rounded-xl font-mono text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    aria-label={showResetPw ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-mute hover:text-ink cursor-pointer"
                  >
                    {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {selectedUser.id === currentUser?.id && (
                  <p className="text-[10.5px] text-amber-700 [html[data-theme='dark']_&]:text-amber-300 mt-1">
                    Resetting your own password will sign you out so you can log in with the new password.
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-line-soft flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(false);
                    setSelectedUser(null);
                    setResetError(null);
                    setResetPasswordVal("");
                    setShowResetPw(false);
                  }}
                  className="btn-secondary px-4 py-2 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary disabled:opacity-50 px-5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Update Password</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
