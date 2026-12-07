import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic page gate (Next 16 `proxy`, formerly middleware): no session cookie → /crm/login.
 * NOT the security boundary — every API route verifies the session itself (requireUser).
 * Off by default so the prototype screens (localStorage login) keep working until Phase 6 swaps in the real login.
 * Turn on with CRM_AUTH_GUARD=1 in Vercel env (the legacy ERP_AUTH_GUARD=1 name is still honoured).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Private CRM portal: the root has no public page. Signed-in staff land on the dashboard, everyone else on login.
  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = request.cookies.has("bf_session") ? "/crm/dashboard" : "/crm/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if ((process.env.CRM_AUTH_GUARD ?? process.env.ERP_AUTH_GUARD) !== "1") return NextResponse.next();
  if (pathname === "/crm/login") return NextResponse.next();
  if (request.cookies.has("bf_session")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/crm/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/", "/crm/:path*"] };
