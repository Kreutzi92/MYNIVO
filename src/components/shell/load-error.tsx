"use client";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { invalidateAppData } from "@/lib/data/query-client";

export function LoadError() {
  return (
    <Card>
      <EmptyState icon={WifiOff} title="Daten konnten nicht geladen werden" text="Prüfe deine Verbindung. Sobald du wieder online bist, wird automatisch aktualisiert."
        action={<Button size="sm" variant="secondary" onClick={invalidateAppData}><RefreshCw /> Erneut versuchen</Button>} />
    </Card>
  );
}
