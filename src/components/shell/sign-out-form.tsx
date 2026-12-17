"use client";
import { clearLocalData } from "@/lib/data/query-client";

/** Abmelden: zuerst lokalen Datenbestand löschen, dann Server-Abmeldung. */
export function SignOutForm({ children }: { children: React.ReactNode }) {
  return (
    <form action="/auth/abmelden" method="post" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      await clearLocalData();
      form.submit();
    }}>
      {children}
    </form>
  );
}
