import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, INVITE_COOKIE_OPTS, inviteTokenFromPath } from "@/lib/invite-memory";

const PUBLIC_PATHS = ["/api/push/dispatch", "/anmelden", "/registrieren", "/passwort-vergessen", "/auth", "/datenschutz", "/impressum", "/offline"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Validiert das JWT (Signatur) und erneuert die Session bei Bedarf.
  const { data } = await supabase.auth.getClaims();
  const isAuthed = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = path === "/" || PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!isAuthed && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/anmelden";
    url.search = "";
    url.searchParams.set("weiter", path);
    const res = NextResponse.redirect(url);
    // Einladungslink merken – damit niemand im Onboarding aus Versehen einen eigenen Haushalt gründet
    const invite = inviteTokenFromPath(path);
    if (invite) res.cookies.set(INVITE_COOKIE, invite, INVITE_COOKIE_OPTS);
    return res;
  }
  if (isAuthed && (path === "/anmelden" || path === "/registrieren")) {
    const url = request.nextUrl.clone();
    url.pathname = "/uebersicht";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
