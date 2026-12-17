import { describe, expect, it } from "vitest";
import { noteLines, todoProgress, toggleTodo } from "@/lib/notes";

describe("Notiz-Checklisten", () => {
  const body = "Einkauf fürs Fest\n- [ ] Kerzen\n- [x] Lichterkette\n* [ ] Geschenkpapier\nText - [ ] kein Todo";
  it("erkennt Checklisten-Zeilen", () => {
    const l = noteLines(body);
    expect(l.filter((x) => x.kind === "todo")).toHaveLength(3);
    expect(l[4].kind).toBe("text");
  });
  it("schaltet genau eine Zeile um", () => {
    const t = toggleTodo(body, 1);
    expect(t.split("\n")[1]).toBe("- [x] Kerzen");
    expect(toggleTodo(t, 1)).toBe(body);
    expect(toggleTodo(body, 0)).toBe(body);
  });
  it("Fortschritt", () => {
    expect(todoProgress(body)).toEqual({ done: 1, total: 3 });
  });
});
