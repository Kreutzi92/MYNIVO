"use client";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openTx, type TxEdit } from "@/components/finance/transaction-dialog";

export function TxButtons() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => openTx({ kind: "expense" })}><ArrowUpRight /> Ausgabe</Button>
      <Button size="sm" variant="secondary" onClick={() => openTx({ kind: "income" })}><ArrowDownLeft /> Einnahme</Button>
      <Button size="sm" variant="secondary" onClick={() => openTx({ kind: "transfer" })}><ArrowLeftRight /> Umbuchung</Button>
    </div>
  );
}

export function EditTxButton({ tx, children, className }: { tx: TxEdit; children: React.ReactNode; className?: string }) {
  return <button className={className} onClick={() => openTx({ edit: tx })}>{children}</button>;
}
