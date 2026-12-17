"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { invalidateAppData } from "@/lib/data/query-client";
import { motion } from "motion/react";
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, LayoutGrid, Plus, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { WIDGETS, widgetAllowed, type WidgetSize } from "@/lib/widgets";
import { cn } from "@/lib/utils";
import { saveLayout, setHouseholdDefault } from "@/app/(app)/uebersicht/actions";

type W = { widget_type: string; size: WidgetSize; hidden: boolean };

const SPAN: Record<WidgetSize, string> = {
  sm: "col-span-1",
  md: "col-span-2",
  lg: "col-span-2 lg:col-span-3",
  xl: "col-span-2 lg:col-span-4",
};
const NEXT_SIZE: Record<WidgetSize, WidgetSize> = { sm: "md", md: "lg", lg: "xl", xl: "sm" };
const SIZE_LABEL: Record<WidgetSize, string> = { sm: "S", md: "M", lg: "L", xl: "XL" };

function Item({ w, node, editing, onToggle, onResize }: {
  w: W; node: React.ReactNode; editing: boolean; onToggle: () => void; onResize: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: w.widget_type, disabled: !editing });
  if (!editing && w.hidden) return null;
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(SPAN[w.size], "relative", isDragging && "z-10 opacity-80", editing && w.hidden && "opacity-40")}>
      {editing && (
        <div className="absolute -top-2 right-3 z-10 flex gap-1 rounded-full border border-line bg-card p-1 shadow-float">
          <button {...attributes} {...listeners} className="grid size-7 cursor-grab touch-none place-items-center rounded-full hover:bg-field" aria-label="Verschieben">
            <GripVertical className="size-4" />
          </button>
          <button onClick={onResize} className="grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-[11px] font-semibold hover:bg-field" aria-label={`Größe ändern (aktuell ${SIZE_LABEL[w.size]})`}>
            <Maximize2 className="mr-0.5 size-3" />{SIZE_LABEL[w.size]}
          </button>
          <button onClick={onToggle} className="grid size-7 place-items-center rounded-full hover:bg-field" aria-label={w.hidden ? "Einblenden" : "Ausblenden"}>
            {w.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        </div>
      )}
      <div className={cn("h-full", editing && "pointer-events-none select-none ring-2 ring-dashed ring-primary/30 rounded-[var(--radius-card)]")}>
        {node ?? <div className="skeleton h-40 rounded-[var(--radius-card)]" />}
      </div>
    </div>
  );
}

export function DashboardGrid({ initial, nodes, scope, enabledModules, canSetDefault }: {
  initial: W[]; nodes: Record<string, React.ReactNode>; scope: "me" | "family"; enabledModules: string[]; canSetDefault: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<W[]>(initial);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    setItems((it) => arrayMove(it, it.findIndex((x) => x.widget_type === e.active.id), it.findIndex((x) => x.widget_type === e.over!.id)));
  };
  const save = (next = items, refresh = false) => start(async () => {
    const r = await saveLayout(next);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Dashboard gespeichert.");
    setEditing(false);
    invalidateAppData();
    if (refresh) router.refresh();
  });
  const available = WIDGETS.filter((w) => widgetAllowed(w, scope) && enabledModules.includes(w.module) && !items.some((i) => i.widget_type === w.type));

  return (
    <>
      <div className="mb-4 flex justify-end gap-2">
        {editing ? (
          <>
            <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Widget</Button>
            {canSetDefault && <Button variant="ghost" size="sm" onClick={() => start(async () => { const r = await setHouseholdDefault(items.filter((i) => !i.hidden).map((i) => i.widget_type)); if (r.ok) toast.success(r.message!); else toast.error(r.error); })}>Für alle als Standard</Button>}
            <Button variant="ghost" size="sm" onClick={() => { setItems(initial); setEditing(false); }}>Abbrechen</Button>
            <Button size="sm" disabled={pending} onClick={() => save()}>Fertig</Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}><LayoutGrid /> Anpassen</Button>
        )}
      </div>
      {items.filter((i) => !i.hidden).length === 0 && !editing ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-line-strong p-10 text-center">
          <p className="font-medium">Dein Dashboard ist leer</p>
          <p className="mt-1 text-[13px] text-muted">Füge Widgets hinzu, um das Wichtigste auf einen Blick zu sehen.</p>
          <Button className="mt-4" onClick={() => { setEditing(true); setAdding(true); }}><Plus /> Widgets hinzufügen</Button>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map((i) => i.widget_type)} strategy={rectSortingStrategy}>
            <motion.div layout data-no-swipe={editing || undefined} className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {items.map((w) => (
                <Item key={w.widget_type} w={w} node={nodes[w.widget_type]} editing={editing}
                  onToggle={() => setItems((it) => it.map((x) => (x.widget_type === w.widget_type ? { ...x, hidden: !x.hidden } : x)))}
                  onResize={() => setItems((it) => it.map((x) => (x.widget_type === w.widget_type ? { ...x, size: NEXT_SIZE[x.size] } : x)))} />
              ))}
            </motion.div>
          </SortableContext>
        </DndContext>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent title="Widget hinzufügen" description="Ausgewählte Widgets erscheinen am Ende." wide>
          {available.length === 0 ? <p className="text-[14px] text-muted">Alle verfügbaren Widgets sind bereits im Dashboard.</p> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {available.map((w) => (
                <button key={w.type} onClick={() => {
                  const next = [...items, { widget_type: w.type, size: w.defaultSize, hidden: false }];
                  setItems(next);
                  setAdding(false);
                  save(next, true);
                }} className="flex items-center justify-between rounded-2xl border border-line px-4 py-3 text-left hover:border-primary">
                  <span><span className="block text-[14px] font-medium">{w.label}</span><span className="text-[12px] text-muted">{w.group}</span></span>
                  <Plus className="size-4 text-primary" />
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
