# MYNIVO online stellen (Vercel + Supabase)

Ziel: MYNIVO unter einer eigenen Adresse (z. B. `https://mynivo.vercel.app`) erreichbar machen.
Beide Dienste haben einen kostenlosen Tarif. MYNIVO bekommt ein **eigenes, neues** Supabase-Projekt –
kein bestehendes Projekt wiederverwenden.

## 1. Supabase-Projekt anlegen
1. supabase.com → **New project**, Name `mynivo`, Region **Frankfurt (eu-central-1)**.
2. Ein starkes **Datenbank-Passwort** vergeben und sicher notieren.
3. Nach dem Anlegen notieren:
   - **Project Ref**: steht in der URL `https://supabase.com/dashboard/project/<ref>`
   - **Project URL**: `https://<ref>.supabase.co`
   - Project Settings → **API Keys**: den *Publishable key* (`sb_publishable_…`) und einen *Secret key* (`sb_secret_…`).

## 2. Datenbank einrichten (per GitHub, geht auch am Handy)
1. supabase.com → Account → **Access Tokens** → neuen Token erzeugen.
2. GitHub-Repo → Settings → Secrets and variables → **Actions** → drei *Repository secrets* anlegen:
   - `SUPABASE_ACCESS_TOKEN` – der Token aus Schritt 1
   - `SUPABASE_PROJECT_REF` – die Project Ref
   - `SUPABASE_DB_PASSWORD` – das Datenbank-Passwort
3. Repo → **Actions** → „Supabase: Datenbank einrichten“ → **Run workflow**
   - Erst mit Haken bei *Probelauf* starten: zeigt die 10 Migrationen an.
   - Dann ohne Haken: spielt sie ein (Tabellen, Rechte/RLS, Funktionen, Speicher-Buckets).

## 3. Anmeldung in Supabase konfigurieren
Authentication → **URL Configuration**
- Site URL: `https://<deine-vercel-adresse>`
- Redirect URLs: `https://<deine-vercel-adresse>/**`

Authentication → **Sign In / Providers → Email**
- „Confirm email“ an, „Secure email change“ an, „Secure password change“ an
- Minimale Passwortlänge **10**, Anforderung „Buchstaben und Ziffern“

Authentication → **Multi-Factor** → TOTP aktiviert lassen.

> **Wichtig – E-Mails:** Der eingebaute Mailversand von Supabase schickt nur an Adressen von
> Mitgliedern deines Supabase-Teams und nur wenige Mails pro Stunde. Für Tests mit der eigenen Adresse
> reicht das. Damit sich weitere Personen (Familie) registrieren können, unter Authentication →
> **SMTP Settings** einen eigenen Mail-Anbieter eintragen (z. B. Brevo oder Resend, beide mit Gratis-Kontingent).

## 4. Vercel
1. vercel.com → **Add New → Project** → GitHub-Repo `MYNIVO` importieren (Framework: Next.js wird erkannt).
2. **Environment Variables** eintragen (Vorlage: `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
   - `NEXT_PUBLIC_SITE_URL` = deine Vercel-Adresse
   - `LEGAL_OPERATOR_NAME`, `LEGAL_OPERATOR_ADDRESS`, `LEGAL_CONTACT_EMAIL` (für Impressum/Datenschutz)
3. **Deploy**. Vercel baut automatisch bei jedem Push auf den Produktions-Branch neu.
4. Nach dem ersten Deploy die tatsächliche Adresse in Supabase (Schritt 3) und in `NEXT_PUBLIC_SITE_URL` prüfen
   und danach einmal **Redeploy** auslösen.

## 5. Testen
- Registrieren → Bestätigungsmail → Onboarding → Übersicht.
- Auf dem iPhone in Safari öffnen → Teilen → **Zum Home-Bildschirm**: MYNIVO startet wie eine App.

## Sicherheit
- `SUPABASE_SECRET_KEY` umgeht die Zeilenrechte (RLS) und wird nur serverseitig für die Kontolöschung genutzt.
  Nie in den Code, nie mit `NEXT_PUBLIC_` beginnend.
- Alle Daten sind per Row Level Security geschützt; der Schutz gilt auch bei direkten API-Aufrufen.
