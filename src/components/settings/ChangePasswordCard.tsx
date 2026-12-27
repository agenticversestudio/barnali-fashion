"use client";

import React, { useState } from "react";
import { authApi } from "@/lib/api";
import { errMsg } from "@/lib/utils";
import { notify, askMasterCode } from "@/lib/notify";
import { useAuth } from "@/context/AuthContext";

const field = "w-full min-h-11 p-2.5 bg-ivory border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum";

/** Every signed-in user (owner or staff) changes their own password here. */
export function ChangePasswordCard() {
  const { isAdmin } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < 8) return setError("New password must be at least 8 characters.");
    if (next !== again) return setError("The two new passwords do not match.");
    if (next === current) return setError("The new password must be different from the current one.");
    let code: string | undefined;
    if (isAdmin) {
      const c = await askMasterCode("Change your own password? Enter your 4-digit Master Delete Code to confirm.", "Change password");
      if (!c) return;
      code = c;
    }
    setBusy(true);
    try {
      await authApi.changePassword({ currentPassword: current, newPassword: next }, code);
      setCurrent("");
      setNext("");
      setAgain("");
      notify("Password changed. Other devices were signed out.");
    } catch (err) {
      setError(errMsg(err, "Could not change the password"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="surface p-6 space-y-3" autoComplete="off">
      <div className="font-bold text-ink text-sm pb-2 border-b border-line-soft">Change my password</div>
      <p className="text-xs text-ink-soft">
        Enter your current password, then the new one (at least 8 characters). Your other devices will be signed out; this one stays signed in.{isAdmin && " As the owner you will also be asked for your 4-digit code."}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">Current password</label>
          <input type={show ? "text" : "password"} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">New password</label>
          <input type={show ? "text" : "password"} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-ink-soft uppercase mb-1">New password again</label>
          <input type={show ? "text" : "password"} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={field} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs text-ink-soft cursor-pointer">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
      </label>
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      <button type="submit" disabled={busy || !current || !next || !again} className="px-4 min-h-11 bg-plum hover:bg-plum-dark text-white text-xs font-bold rounded-xl disabled:opacity-60 cursor-pointer">
        {busy ? "Saving..." : "Change password"}
      </button>
    </form>
  );
}
