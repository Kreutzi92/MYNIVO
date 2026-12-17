"use client";
import { DropdownMenu as M } from "radix-ui";
import { cn } from "@/lib/utils";

export const Dropdown = M.Root;
export const DropdownTrigger = M.Trigger;
export function DropdownContent({ className, align = "end", ...props }: React.ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={6}
        className={cn("z-50 min-w-48 rounded-2xl border border-line bg-card p-1.5 shadow-pop", className)} {...props} />
    </M.Portal>
  );
}
export function DropdownItem({ className, ...props }: React.ComponentProps<typeof M.Item>) {
  return (
    <M.Item className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] outline-none data-[highlighted]:bg-field [&_svg]:size-4 [&_svg]:text-muted", className)} {...props} />
  );
}
export const DropdownSeparator = () => <M.Separator className="my-1 h-px bg-line" />;
export const DropdownLabel = ({ children }: { children: React.ReactNode }) => (
  <M.Label className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">{children}</M.Label>
);
