"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import { invalidateAppData } from "@/lib/data/query-client";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import { ActionForm } from "./form-kit";
import type { ActionResult } from "@/lib/server/actions";

type Action = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

/** Dialog mit Formular (Server Action). Öffnet optional über ?neu=<openParam>. */
export function FormDialog({ title, description, action, trigger, children, openParam, wide, onDone }: {
  title: string; description?: string; action: Action; trigger?: React.ReactNode;
  children: (state: ActionResult | null) => React.ReactNode; openParam?: string; wide?: boolean; onDone?: (result: ActionResult) => void;
}) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const fromUrl = !!openParam && sp.get("neu") === openParam;
  const [open, setOpen] = useState(false);
  const isOpen = open || fromUrl;
  const close = () => {
    setOpen(false);
    if (fromUrl) router.replace(path, { scroll: false });
  };
  return (
    <Dialog open={isOpen} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent title={title} description={description} wide={wide}>
        <ActionForm action={action} className="space-y-4" onSuccess={(r) => { close(); onDone?.(r); }}>
          {(s) => children(s)}
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** Führt eine Server Action aus, zeigt Toast; optional mit Bestätigung. */
export function ActionButton({ run, confirm, children, ...props }: Omit<ButtonProps, "onClick"> & {
  run: () => Promise<ActionResult>; confirm?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button {...props} disabled={pending || props.disabled} onClick={() => {
      if (confirm && !window.confirm(confirm)) return;
      start(async () => {
        const r = await run();
        if (r.ok) { invalidateAppData(); if (r.message) toast.success(r.message); }
        else toast.error(r.error);
      });
    }}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}

/** Kontrollierter Dialog-Öffner, z. B. für Bearbeiten-Ansichten. */
export function useDialogState<T>() {
  const [item, setItem] = useState<T | null>(null);
  return { item, open: (v: T) => setItem(v), close: () => setItem(null), isOpen: item !== null };
}

export function AutoOpen({ param, onOpen }: { param: string; onOpen: () => void }) {
  const sp = useSearchParams();
  useEffect(() => {
    if (sp.get("neu") === param) onOpen();
  }, [sp, param, onOpen]);
  return null;
}

export function ControlledFormDialog({ title, description, action, onClose, children, wide }: {
  title: string; description?: string; action: Action; onClose: () => void; children: (s: ActionResult | null) => React.ReactNode; wide?: boolean;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={title} description={description} wide={wide}>
        <ActionForm action={action} className="space-y-4" onSuccess={onClose}>{(s) => children(s)}</ActionForm>
      </DialogContent>
    </Dialog>
  );
}
