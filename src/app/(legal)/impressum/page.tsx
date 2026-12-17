import { legalInfo } from "@/lib/server/legal";
import { MissingOperator } from "../missing";

export const metadata = { title: "Impressum" };

export default function ImprintPage() {
  const l = legalInfo();
  return (
    <>
      <h1>Impressum</h1>
      {!l.complete && <MissingOperator />}
      <h2>Angaben gemäß § 5 DDG</h2>
      <p className="whitespace-pre-line">{l.name ?? "—"}{"\n"}{l.address ?? "—"}</p>
      {l.representative && <p>Vertreten durch: {l.representative}</p>}
      <h2>Kontakt</h2>
      <p>E-Mail: {l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : "—"}{l.phone && <><br />Telefon: {l.phone}</>}</p>
      {l.register && <><h2>Registereintrag</h2><p>{l.register}</p></>}
      {l.vatId && <><h2>Umsatzsteuer-ID</h2><p>{l.vatId}</p></>}
      <h2>Verbraucherstreitbeilegung</h2>
      <p>Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
    </>
  );
}
