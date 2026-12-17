/**
 * Merkt sich einen Einladungslink über Registrierung und E-Mail-Bestätigung hinweg –
 * auch wenn die Bestätigungsmail in einem anderen Browser/der Mail-App geöffnet wird.
 * Zwei Wege: Cookie (gleiches Gerät) und user_metadata.invite_token (jedes Gerät).
 */
export const INVITE_COOKIE = "mynivo-invite";
export const INVITE_TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/;
export const INVITE_COOKIE_OPTS = {
  path: "/", sameSite: "lax" as const, httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30,
};

/** Token aus einem Pfad /einladung/<token> (sonst null). */
export function inviteTokenFromPath(path: string): string | null {
  const m = /^\/einladung\/([^/?#]+)$/.exec(path);
  return m && INVITE_TOKEN_RE.test(m[1]) ? m[1] : null;
}
