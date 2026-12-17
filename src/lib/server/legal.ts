import "server-only";

/** Betreiberangaben kommen aus der Umgebung – nie fest im Code. */
export function legalInfo() {
  const v = (k: string) => process.env[k]?.trim() || null;
  const info = {
    name: v("LEGAL_OPERATOR_NAME"),
    address: v("LEGAL_OPERATOR_ADDRESS"),
    email: v("LEGAL_CONTACT_EMAIL"),
    phone: v("LEGAL_CONTACT_PHONE"),
    representative: v("LEGAL_REPRESENTATIVE"),
    register: v("LEGAL_REGISTER"),
    vatId: v("LEGAL_VAT_ID"),
    dpo: v("LEGAL_DPO_CONTACT"),
    hosting: v("LEGAL_HOSTING_REGION") ?? "EU (Frankfurt)",
  };
  return { ...info, complete: !!(info.name && info.address && info.email) };
}
