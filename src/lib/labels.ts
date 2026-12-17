export const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  checking: "Girokonto", savings: "Sparkonto", call_money: "Tagesgeld", cash: "Bargeld", credit_card: "Kreditkarte", paypal: "PayPal", custom: "Sonstiges",
};
export const OBLIGATION_LABEL: Record<string, string> = {
  rent: "Miete", electricity: "Strom", gas: "Gas", internet: "Internet", mobile: "Mobilfunk", insurance: "Versicherung", vehicle: "Fahrzeug",
  streaming: "Streaming", membership: "Mitgliedschaft", loan: "Kredit", subscription: "Abonnement", salary: "Gehalt", child_benefit: "Kindergeld", custom: "Sonstiges",
};
export const FREQ_LABEL: Record<string, string> = { weekly: "wöchentlich", monthly: "monatlich", quarterly: "vierteljährlich", half_yearly: "halbjährlich", yearly: "jährlich" };
export const PERIOD_LABEL: Record<string, string> = { weekly: "Woche", monthly: "Monat", yearly: "Jahr", custom: "Zeitraum" };
export const EI_TYPE_LABEL: Record<string, string> = {
  salary: "Gehalt", child_benefit: "Kindergeld", child_supplement: "Kinderzuschlag", tax_refund: "Steuererstattung", repayment: "Rückzahlung", receivable: "Offene Forderung", other: "Sonstiges",
};
export const EI_STATUS_LABEL: Record<string, string> = {
  planned: "Geplant", applied: "Beantragt", processing: "In Bearbeitung", confirmed: "Bestätigt", partially_received: "Teilweise eingegangen",
  received: "Eingegangen", rejected: "Abgelehnt", overdue: "Überfällig",
};
export const FINANCE_MODEL_LABEL: Record<string, string> = {
  shared_pool: "Gemeinsame Kasse", separate: "Getrennte Konten", split_50_50: "50/50-Aufteilung", income_based: "Einkommensabhängig",
  custom_percent: "Individuelle Prozente", fixed_contribution: "Feste Beiträge", per_bill: "Zuordnung je Rechnung",
};
