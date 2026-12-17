# MYNIVO – Entwicklungsstand

> Wird laufend gepflegt, damit eine neue Sitzung ohne Informationsverlust weiterarbeiten kann.
> Letzte Aktualisierung: 2026-12-17

## Lokale Umgebung

- Next.js 16.5 (App Router), React 19.3, TypeScript strict, Tailwind 4.3
- Supabase **nur lokal** (Docker, CLI 3.6). Start: `npx supabase start -x vector,logflare,edge-runtime,imgproxy,studio,postgres-meta,supavisor`
- Migrationen einspielen: `npx supabase db reset`
- Typen: `npx supabase gen types typescript --local > src/lib/supabase/database.types.ts`
- `.env.local` enthält ausschließlich die Standard-Schlüssel des lokalen Stacks.
- Mails (Bestätigung, Passwort-Reset) landen lokal in Mailpit: http://127.0.0.1:54324

## Status nach Phasen

Legende: ✅ fertig & getestet · 🟡 teilweise · ⬜ offen

### Phase 1 – Fundament
- ✅ Datenbankschema (6 Migrationen, ~50 Tabellen, RLS auf allen Tabellen)
- ✅ Sichtbarkeitsmodell privat / Haushalt / ausgewählte Mitglieder + `resource_shares`
- ✅ Rollen owner/admin/adult/teen/child/guest, serverseitig in DB-Funktionen
- ✅ Haushalt erstellen, einladen (Token-Hash + Code, Ablauf, Max-Nutzungen), beitreten, entfernen, austreten, Rollen, Eigentümerwechsel, löschen
- ✅ Auth: Registrierung, Login, E-Mail-Bestätigung, Passwort vergessen/neu, TOTP-2FA-Login-Schritt, Abmelden (lokal/global)
- ✅ Onboarding (8 Schritte, optionale überspringbar)
- ✅ App-Shell: Sidebar (einklappbar), Bottom-Nav mit Plus-Button, Quick-Actions, Bereichsumschalter, Theme
- ✅ Designsystem, Logo, App-Icon, PWA-Manifest

### Phase 2 – Kernprodukt
- ✅ Dashboard mit Widget-System (verschieben, Größe, ausblenden, hinzufügen, persistent je Bereich)
- ✅ Finanz-Engine (deterministisch, Unit-Tests)
- ✅ Finanz-UI: Überblick (frei verfügbar mit Herleitung), Buchungen (Filter, CSV-Import/-Export), Konten, Fixkosten (Teilzahlungen, überfällig), Budgets (75/90/100 %), Erwartete Einnahmen (Teil-Eingänge, idempotent), Prognose (7–365 Tage, 3 Szenarien, Was-wäre-wenn, Tabellenansicht), Schulden (Tilgungsplan), Sparziele, Aufteilung (Modelle, Ausgleich ohne Einkommensoffenlegung)
  - Smoke-Test: `node scripts/e2e-finance-smoke.mjs` (nur lokal, legt fiktiven Testnutzer an und löscht ihn wieder)
- ⬜ Einkauf-UI mit Realtime
- ⬜ Kalender-UI
- ⬜ Aufgaben-UI

### Phase 3–5
- ⬜ siehe ROADMAP.md

## Tests

Stand 2026-12-17: Typecheck ✅ · Lint ✅ · Unit 43/43 ✅ · Integration 18/18 ✅ · `next build` ✅

- `npm run test:unit` – Finanz-, Datums-, Kalender-, ICS-Logik
- `npm run test:integration` – RLS/Datenschutz gegen lokale Supabase (QA-Szenarien 1–6, 8–11, 14)

## Nächste konkrete Schritte

1. Einkaufen mit Realtime (Listen, Abschluss genau einmal buchen, Preise, Vorrat)
2. Gesundheit-Seite (Actions existieren bereits)
3. Kalender, Aufgaben
4. Einstellungen (Haushalt/Mitglieder/Einladungen, Sicherheit, Export, Löschen)

## Fachliche Entscheidungen (Finanzen)

- Überfällige offene Ausgaben (bis 60 Tage) werden vom freien Geld abgezogen und in der Prognose heute eingeplant.
- Überfällige Einnahmen gelten in der Prognose nie als „sicher“ (nur optimistisch).
- Erwartete Einnahmen können nicht manuell auf „eingegangen“ gesetzt werden – nur per Verbuchung (erzeugt genau eine Buchung).
- Aufteilung: „Eingezahlt“ = Einnahmen mit Kategorie „Haushaltsbeitrag“ + Umbuchungen auf Haushaltskonten. Nur Erwachsene (owner/admin/adult) tragen Kosten.
- Diagrammfarben: validierte kategoriale Palette (`--series-1..3`), getrennt von Status- und Markenfarben.
