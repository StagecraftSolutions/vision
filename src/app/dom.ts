export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export type Child = Node | string | number | false | null | undefined;
/** Element bauen; Texte landen immer als Text, nie als HTML */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> & Record<string, unknown> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.includes("-")) e.setAttribute(k, String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
  e.append(...kids.filter((c): c is Node | string | number => c !== false && c != null).map((c) => (c instanceof Node ? c : String(c))));
  return e;
}
