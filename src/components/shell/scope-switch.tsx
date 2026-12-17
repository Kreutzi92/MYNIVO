"use client";
import { useOptimistic, useTransition } from "react";
import { User, Users } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { setScope } from "@/app/(app)/shell-actions";

export function ScopeSwitch({ scope, hasHousehold, className }: {
  scope: "me" | "family"; hasHousehold: boolean; householdName?: string; className?: string;
}) {
  const [optimistic, setOptimistic] = useOptimistic(scope);
  const [, start] = useTransition();
  if (!hasHousehold) return null;
  return (
    <Segmented
      label="Bereich wählen"
      className={className}
      value={optimistic}
      onChange={(v) => start(async () => { setOptimistic(v); await setScope(v); })}
      options={[
        { value: "me", label: "Mein Bereich", icon: <User className="hidden size-3.5 sm:block" aria-hidden /> },
        { value: "family", label: "Unsere Familie", icon: <Users className="hidden size-3.5 sm:block" aria-hidden /> },
      ]}
    />
  );
}
