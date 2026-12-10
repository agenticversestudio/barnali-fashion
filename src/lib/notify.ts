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
