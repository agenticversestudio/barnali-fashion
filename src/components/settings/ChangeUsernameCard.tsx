"use client";

import React, { useState } from "react";
import { authApi } from "@/lib/api";
import { errMsg } from "@/lib/utils";
import { notify, askMasterCode } from "@/lib/notify";
import { useAuth } from "@/context/AuthContext";

const field = "w-full min-h-11 p-2.5 bg-ivory border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum";

/** Owner only: change my own login ID. Needs the login password and the 4-digit code. Staff IDs cannot be changed. */
export function ChangeUsernameCard() {
  const { user, isAdmin } = useAuth();
  const [next, setNext] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!isAdmin) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const id = next.trim().toLowerCase();
    if (id.length < 3 || !/^[a-z0-9._-]+$/.test(id)) return setError("Login ID: at least 3 characters, letters, numbers, . _ - only.");
    const code = await askMasterCode(`Change your login ID to "${id}"? You will sign in with the new ID from now on. Enter your 4-digit code to confirm.`, "Change login ID");
    if (!code) return;
    setBusy(true);
    try {
      await authApi.changeUsername({ currentPassword: password, newUsername: id }, code);
      notify(`Login ID changed to ${id}. Use it the next time you sign in.`);
      window.location.reload();
    } catch (err) {
      setError(errMsg(err, "Could not change the login ID"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="change-login-id" onSubmit={submit} className="surface p-6 space-y-3" autoComplete="off">
      <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft">Change my login ID</div>
      <p className="text-xs text-ink-soft">
        Your login ID now is <span className="font-mono font-bold">@{user?.username}</span>. Enter the new one and your current password. You will also be asked for your 4-digit code.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">New login ID</label>
          <input className={field} value={next} onChange={(e) => setNext(e.target.value.toLowerCase())} maxLength={30} autoCapitalize="none" autoComplete="off" />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Current password</label>
          <input className={field} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || !next || !password} className="px-4 min-h-11 bg-plum hover:bg-plum-dark text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer">
        {busy ? "Saving..." : "Change login ID"}
      </button>
    </form>
  );
}
