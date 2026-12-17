export function MissingOperator() {
  return (
    <div role="alert" className="mb-6 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm">
      <strong>Betreiberangaben fehlen.</strong> Diese Instanz ist nicht für den öffentlichen Betrieb konfiguriert.
      Setze <code>LEGAL_OPERATOR_NAME</code>, <code>LEGAL_OPERATOR_ADDRESS</code> und <code>LEGAL_CONTACT_EMAIL</code> (siehe <code>.env.example</code>).
    </div>
  );
}
