/** Zeilen einer Notiz für die Vorschau: Checklisten „- [ ] …“ / „- [x] …“ werden zu Checkboxen. */
export type NoteLine = { i: number; kind: "todo"; done: boolean; text: string } | { i: number; kind: "text"; text: string };

const TODO = /^\s*[-*]\s\[( |x|X)\]\s?(.*)$/;

export function noteLines(body: string): NoteLine[] {
  return body.split("\n").map((l, i) => {
    const m = l.match(TODO);
    return m ? { i, kind: "todo" as const, done: m[1] !== " ", text: m[2] } : { i, kind: "text" as const, text: l };
  });
}

/** Checkbox in Zeile i umschalten; andere Zeilen bleiben unverändert. */
export function toggleTodo(body: string, i: number) {
  const lines = body.split("\n");
  const m = lines[i]?.match(TODO);
  if (!m) return body;
  lines[i] = lines[i].replace(/\[( |x|X)\]/, m[1] === " " ? "[x]" : "[ ]");
  return lines.join("\n");
}

export function todoProgress(body: string) {
  const todos = noteLines(body).filter((l) => l.kind === "todo") as Extract<NoteLine, { kind: "todo" }>[];
  return { done: todos.filter((t) => t.done).length, total: todos.length };
}
