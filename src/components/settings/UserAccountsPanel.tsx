"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usersApi } from "@/lib/api";
import { errMsg } from "@/lib/utils";
import { notify, askConfirm, askMasterCode } from "@/lib/notify";
import { useAuth } from "@/context/AuthContext";
import type { Role, UserDto } from "@/types/api";

const field = "w-full min-h-11 p-2.5 bg-ivory border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum";
const smallBtn = "px-3 min-h-9 text-[11px] font-bold rounded-lg border border-line bg-ivory text-ink hover:border-plum cursor-pointer disabled:opacity-60";

/** Owner only: make admin / staff logins, set a new password for anyone, disable or sign out a user. */
export function UserAccountsPanel() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [phone, setPhone] = useState("");
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");

  const load = useCallback(async () => {
    try {
      setUsers((await usersApi.list()).users || []);
    } catch (err) {
      notify(errMsg(err, "Could not load users"));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !username.trim() || !password) return notify("Name, username and password are required.");
    if (password.length < 8) return notify("Password must be at least 8 characters.");
    let code: string | undefined;
    if (role === "admin") {
      const c = await askMasterCode(`Make "${username.trim()}" an ADMIN with full owner access? Enter your 4-digit code to confirm.`, "Create admin");
      if (!c) return;
      code = c;
    }
    setBusy(true);
    try {
      await usersApi.create({ name: name.trim(), username: username.trim(), password, role, phone: phone.trim() || undefined }, code);
      setName(""); setUsername(""); setPassword(""); setPhone(""); setRole("staff"); setAdding(false);
      await load();
      notify("Login created. Tell the person their username and password.");
    } catch (err) {
      notify(errMsg(err, "Could not create the login"));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (u: UserDto) => {
    if (resetPw.length < 8) return notify("Password must be at least 8 characters.");
    const code = await askMasterCode(`Set a new password for "${u.username}"? They will be signed out everywhere. Enter your 4-digit code to confirm.`, "Set password");
    if (!code) return;
    setBusy(true);
    try {
      await usersApi.resetPassword(u.id, { password: resetPw }, code);
      setResetFor(null);
      setResetPw("");
      notify(`New password set for ${u.username}. They were signed out everywhere.`);
    } catch (err) {
      notify(errMsg(err, "Could not set the password"));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (u: UserDto) => {
    if (!(await askConfirm(`${u.active ? "Disable" : "Enable"} the login "${u.username}"?`))) return;
    try {
      await usersApi.update(u.id, { active: !u.active });
      await load();
    } catch (err) {
      notify(errMsg(err, "Could not update the login"));
    }
  };

  const signOut = async (u: UserDto) => {
    if (!(await askConfirm(`Sign "${u.username}" out of all devices?`))) return;
    try {
      await usersApi.deleteSessions(u.id);
      notify(`${u.username} was signed out of all devices.`);
    } catch (err) {
      notify(errMsg(err, "Could not sign out"));
    }
  };

  return (
    <div className="surface p-6 space-y-3">
      <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft flex items-center justify-between gap-2">
        <span>Users &amp; Passwords</span>
        <button type="button" onClick={() => setAdding((v) => !v)} className={smallBtn}>{adding ? "Close" : "+ Add user"}</button>
      </div>
      <p className="text-xs text-ink-soft">
        Make a login for a new admin or staff member, or set a new password for anyone who forgot theirs. Staff usernames cannot be changed. The owner can change their own login ID with the &ldquo;Change my login ID&rdquo; box.
      </p>

      {adding && (
        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-line-soft" autoComplete="off">
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Full name</label>
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Username (login ID)</label>
            <input className={field} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={30} autoCapitalize="none" autoComplete="off" placeholder="letters, numbers . _ -" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Password (min 8)</label>
            <input className={field} type="text" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Role</label>
            <select className={field} value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="staff">Staff</option>
              <option value="admin">Admin (owner access)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Phone (optional)</label>
            <input className={field} inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={busy} className="px-4 min-h-11 bg-plum hover:bg-plum-dark text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer">
              {busy ? "Saving..." : "Create login"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-xs text-ink-soft">Loading...</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {users.map((u) => {
            const self = u.id === me?.id;
            return (
              <li key={u.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-ink">{u.name}</span>
                    <span className="ml-2 font-mono text-ink-soft">@{u.username}</span>
                    <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${u.role === "admin" ? "bg-plum/10 text-plum" : "bg-line-soft text-ink-soft"}`}>{u.role.toUpperCase()}</span>
                    {!u.active && <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">DISABLED</span>}
                    {self && <span className="ml-2 text-[10px] text-ink-soft">(you)</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {self && u.role === "admin" && <button type="button" className={smallBtn} onClick={() => document.getElementById("change-login-id")?.scrollIntoView({ behavior: "smooth", block: "center" })}>Change login ID</button>}
                    {!self && <button type="button" className={smallBtn} onClick={() => { setResetFor(resetFor === u.id ? null : u.id); setResetPw(""); }}>New password</button>}
                    {!self && <button type="button" className={smallBtn} onClick={() => signOut(u)}>Sign out</button>}
                    {!self && <button type="button" className={smallBtn} onClick={() => toggle(u)}>{u.active ? "Disable" : "Enable"}</button>}
                  </div>
                </div>
                {resetFor === u.id && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <input className={`${field} sm:max-w-xs`} type="text" autoComplete="off" placeholder="New password (min 8)" value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
                    <button type="button" disabled={busy} className="px-4 min-h-11 bg-plum hover:bg-plum-dark text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer" onClick={() => reset(u)}>Set password</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
