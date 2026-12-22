/**
 * Small non-blocking message (toast) used instead of the browser's alert() box.
 * Plain DOM, no provider needed: call notify("text") or notify("text", "error") from any client code.
 * Success wording is detected automatically when no kind is given.
 */
export type NotifyKind = "ok" | "error";

const OK_WORDS = /success|saved|updated|created|recorded|synced|finished|terminated|paid|completed/i;

export function notify(message: string, kind?: NotifyKind): void {
  if (typeof document === "undefined") return;
  const k: NotifyKind = kind ?? (OK_WORDS.test(message) ? "ok" : "error");
  let host = document.getElementById("crm-toasts");
  if (!host) {
    host = document.createElement("div");
    host.id = "crm-toasts";
    host.setAttribute("aria-live", "polite");
    host.style.cssText =
      "position:fixed;z-index:9999;left:50%;transform:translateX(-50%);bottom:84px;display:flex;flex-direction:column;gap:8px;width:min(92vw,420px);pointer-events:none";
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  el.setAttribute("role", k === "error" ? "alert" : "status");
  el.textContent = message;
  el.style.cssText =
    "pointer-events:auto;padding:12px 14px;border-radius:12px;font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);cursor:pointer;" +
    (k === "error"
      ? "background:#FFF1F2;color:#9F1239;border:1px solid #FECDD3"
      : "background:#ECFDF5;color:#065F46;border:1px solid #A7F3D0");
  const close = () => el.remove();
  el.addEventListener("click", close);
  host.appendChild(el);
  setTimeout(close, k === "error" ? 8000 : 4000);
}

/**
 * In-app yes/no question (replaces the browser's confirm() box). Resolves true on "Yes", false on "No", Escape or a click outside.
 * Usage inside an async handler: if (!(await askConfirm("Delete this expense?"))) return;
 */
export function askConfirm(message: string, yesLabel = "Yes, continue"): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(24,20,30,.55);display:flex;align-items:center;justify-content:center;padding:16px";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:16px;max-width:380px;width:100%;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:system-ui,sans-serif";
    const text = document.createElement("p");
    text.textContent = message;
    text.style.cssText = "margin:0 0 16px;color:#18141E;font-size:14px;line-height:1.45;font-weight:600";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const done = (v: boolean) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(v);
    };
    const mkBtn = (label: string, primary: boolean, v: boolean) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText =
        "min-height:44px;padding:0 16px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;" +
        (primary ? "background:#BE123C;color:#fff;border:0" : "background:#fff;color:#18141E;border:1px solid #E8E2F0");
      b.addEventListener("click", () => done(v));
      return b;
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) done(false); });
    row.append(mkBtn("No", false, false), mkBtn(yesLabel, true, true));
    box.append(text, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    (row.lastChild as HTMLButtonElement).focus();
  });
}

/**
 * Asks the owner for the 4-digit Master Delete Code before a PERMANENT delete. Resolves the code, or null on Cancel / Escape / click outside.
 * Usage: const code = await askMasterCode("Permanently delete booking X?"); if (!code) return; await api.remove(id, code);
 */
export function askMasterCode(message: string, yesLabel = "Delete forever"): Promise<string | null> {
  if (typeof document === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(24,20,30,.55);display:flex;align-items:center;justify-content:center;padding:16px";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;border-radius:16px;max-width:380px;width:100%;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:system-ui,sans-serif";
    const text = document.createElement("p");
    text.textContent = message;
    text.style.cssText = "margin:0 0 12px;color:#18141E;font-size:14px;line-height:1.45;font-weight:600;white-space:pre-line";
    const label = document.createElement("label");
    label.textContent = "Master Delete Code (4 digits)";
    label.style.cssText = "display:block;font-size:11px;font-weight:700;color:#6B6478;text-transform:uppercase;margin-bottom:4px";
    const input = document.createElement("input");
    input.type = "password";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.maxLength = 4;
    input.setAttribute("aria-label", "Master Delete Code");
    input.style.cssText = "width:100%;box-sizing:border-box;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid #E8E2F0;font-size:20px;letter-spacing:8px;text-align:center;font-weight:700";
    const err = document.createElement("div");
    err.style.cssText = "min-height:18px;margin:6px 0 10px;color:#9F1239;font-size:12px;font-weight:600";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const done = (v: string | null) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(v);
    };
    const submit = () => {
      if (!/^\d{4}$/.test(input.value)) { err.textContent = "Enter exactly 4 digits."; input.focus(); return; }
      done(input.value);
    };
    const mkBtn = (txt: string, primary: boolean, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = txt;
      b.style.cssText =
        "min-height:44px;padding:0 16px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;" +
        (primary ? "background:#BE123C;color:#fff;border:0" : "background:#fff;color:#18141E;border:1px solid #E8E2F0");
      b.addEventListener("click", onClick);
      return b;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done(null);
      if (e.key === "Enter") submit();
    };
    input.addEventListener("input", () => { input.value = input.value.replace(/\D/g, "").slice(0, 4); err.textContent = ""; });
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) done(null); });
    row.append(mkBtn("Cancel", false, () => done(null)), mkBtn(yesLabel, true, submit));
    box.append(text, label, input, err, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    input.focus();
  });
}
