import { legalInfo } from "@/lib/server/legal";
import { MissingOperator } from "../missing";

export const metadata = { title: "Datenschutz" };

export default function PrivacyPage() {
  const l = legalInfo();
  return (
    <>
      <h1>Datenschutzerklärung</h1>
      {!l.complete && <MissingOperator />}
      <p>MYNIVO ist eine App zur Organisation deines Alltags – allein oder gemeinsam mit deinem Haushalt. Datenschutz ist dabei Grundprinzip: Alles, was du anlegst, ist zunächst privat.</p>

      <h2>1. Verantwortlicher</h2>
      <p className="whitespace-pre-line">{l.name ?? "—"}{"\n"}{l.address ?? "—"}{"\n"}{l.email ?? ""}</p>
      {l.dpo && <p>Datenschutzbeauftragte:r: {l.dpo}</p>}

      <h2>2. Welche Daten wir verarbeiten</h2>
      <ul>
        <li><strong>Konto:</strong> E-Mail-Adresse, Passwort (nur als Hash), Name, optional Geburtsdatum und Profilbild.</li>
        <li><strong>Inhalte:</strong> was du in den Modulen anlegst – z. B. Termine, Aufgaben, Einkaufslisten, Finanzen, Dokumente, Notizen.</li>
        <li><strong>Gesundheitsdaten</strong> (Art. 9 DSGVO): nur, wenn du sie selbst einträgst. Sie sind immer privat und können nicht mit dem Haushalt geteilt werden.</li>
        <li><strong>Technische Daten:</strong> Sitzungsinformationen (Gerät/Browser, IP-Adresse) zur Absicherung deines Kontos.</li>
      </ul>

      <h2>3. Zwecke und Rechtsgrundlagen</h2>
      <ul>
        <li>Bereitstellung der App und deines Kontos – Art. 6 Abs. 1 lit. b DSGVO (Vertrag).</li>
        <li>Gesundheitsdaten – Art. 9 Abs. 2 lit. a DSGVO (deine ausdrückliche Einwilligung durch Eingabe; jederzeit löschbar).</li>
        <li>MYNIVO AI – Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, in den Einstellungen widerrufbar).</li>
        <li>Sicherheit, Missbrauchsschutz (z. B. Begrenzung von Anmeldeversuchen) – Art. 6 Abs. 1 lit. f DSGVO.</li>
      </ul>

      <h2>4. Teilen im Haushalt</h2>
      <p>Mitglieder deines Haushalts sehen nur Inhalte, die du im Bereich „Unsere Familie“ anlegst oder ausdrücklich freigibst – abgestuft nach Rolle (z. B. sehen Kinder keine Finanzen). Kalendertermine kannst du als „beschäftigt“ ohne Details teilen.</p>

      <h2>5. Hosting und Empfänger</h2>
      <p>Die Daten werden bei unserem Infrastruktur-Dienstleister (Datenbank, Authentifizierung, Dateispeicher) in der Region {l.hosting} gespeichert. Mit ihm besteht ein Auftragsverarbeitungsvertrag nach Art. 28 DSGVO. Eine Weitergabe an Dritte zu Werbezwecken findet nicht statt.</p>

      <h2>6. Cookies und Tracking</h2>
      <p>Wir setzen ausschließlich technisch notwendige Cookies (Anmeldung, gewählter Bereich). Es gibt kein Tracking, keine Analyse- oder Werbe-Cookies.</p>

      <h2>7. Speicherdauer</h2>
      <p>Deine Daten speichern wir, solange dein Konto besteht. Löschst du dein Konto, werden alle privaten Daten und Dateien unmittelbar gelöscht. Inhalte, die du mit einem Haushalt geteilt hast, gehen an dessen Eigentümer:in über.</p>

      <h2>8. Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch sowie auf Widerruf erteilter Einwilligungen. Export und Kontolöschung kannst du jederzeit selbst unter <em>Einstellungen → Daten &amp; Konto</em> ausführen. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>
    </>
  );
}
