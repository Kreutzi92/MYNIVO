import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeRedirect } from "@/lib/utils";

/** Bestätigungs-, Wiederherstellungs- und OAuth-Rücksprung. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeRedirect(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }
  const target = new URL(ok ? next : "/anmelden?fehler=link", url.origin);
  return NextResponse.redirect(target);
}
