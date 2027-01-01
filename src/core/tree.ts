// Aufbau des Plans als Baum: Spiegelebenen, Gruppen ineinander, Baugruppen und lose Teile nach Ebene und Art. Anzeige: src/app/tree.ts
import { chain, groupName, mirroredAt } from "./groups.ts";
import { LAYERS, type Item, type Layer, type Plan } from "./plan.ts";

/** `id`: Kennung von Ebene, Gruppe, Baugruppe oder Teileart. `up`: Gruppe, in der die Zeile liegt */
export interface Node { key: string; kind: "planes" | "plane" | "pair" | "layer" | "group" | "asm" | "type" | "item"; name: string; id: string; ids: string[]; kids: Node[]; up?: string; twin?: true }

const sorted = (l: Node[]) => l.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
const by = <K>(items: Item[], key: (i: Item) => K) => { const m = new Map<K, Item[]>(); for (const i of items) { const k = key(i); (m.get(k) ?? m.set(k, []).get(k)!).push(i); } return m; };
const ids = (l: Item[]) => l.map((i) => i.id);

function types(plan: Plan, items: Item[], at: string, up?: string): Node[] {
  return sorted([...by(items, (i) => i.part)].map(([part, l]) => {
    const name = plan.parts[part].name, one = (i: Item, n: string): Node => ({ key: `i:${i.id}`, kind: "item", name: n, id: i.id, ids: [i.id], kids: [], ...(up ? { up } : {}), ...(i.twin ? { twin: true as const } : {}) });
    return l.length === 1 ? one(l[0], name) : { key: `t:${at}:${part}`, kind: "type", name, id: part, ids: ids(l), kids: l.map((i, k) => one(i, `${name} ${k + 1}`)), ...(up ? { up } : {}) };
  }));
}
function level(plan: Plan, items: Item[], up?: string): Node[] {
  const sub = (i: Item) => { const c = chain(plan.groups, i.group); return (up ? c.slice(0, c.indexOf(up)) : c).at(-1); }, sets = by(items, sub), loose = sets.get(undefined) ?? [], inUp = up ? { up } : {}; sets.delete(undefined);
  const groups = [...sets].map(([g, l]): Node => ({ key: `g:${g}`, kind: "group", name: groupName(plan, g!), id: g!, ids: ids(l), kids: level(plan, l, g), ...inUp, ...(l.every((i) => i.twin) ? { twin: true as const } : {}) }));
  const built = by(loose, (i) => i.asm?.id), rest = built.get(undefined) ?? []; built.delete(undefined);
  const asm = [...built].map(([a, l]): Node => ({ key: `a:${a}`, kind: "asm", name: plan.assemblies?.[l[0].asm!.of]?.name ?? "Baugruppe", id: a!, ids: ids(l), kids: [], ...inUp, ...(l[0].twin ? { twin: true as const } : {}) }));
  const layers = by(rest, (i) => plan.parts[i.part].layer);
  return [...sorted(groups), ...sorted(asm), ...(up || (plan.level && layers.size < 2) ? types(plan, rest, up ?? "", up) : (Object.keys(LAYERS) as Layer[]).flatMap((l): Node[] => (layers.has(l) ? [{ key: `l:${l}`, kind: "layer", name: LAYERS[l], id: l, ids: ids(layers.get(l)!), kids: types(plan, layers.get(l)!, l) }] : [])))];
}
/** Baum des Plans. `items`: was gerade gilt, zum Beispiel nur der offene Raum */
export function tree(plan: Plan, items: Item[]): Node[] {
  const here = new Set(ids(items)), planes = Object.entries(plan.planes ?? {}).map(([id, p]): Node => ({ key: `p:${id}`, kind: "plane", name: p.name, id, ids: [], kids: mirroredAt(plan, id).flatMap((of): Node[] => {
    const all = plan.items.filter((i) => i.twin?.of === of && here.has(i.id)), first = all.filter((i) => i.twin!.n === Math.min(...all.map((x) => x.twin!.n))); if (!first.length) return [];
    const g = chain(plan.groups, first[0].group).filter((x) => first.every((i) => chain(plan.groups, i.group).includes(x)) && !all.every((i) => chain(plan.groups, i.group).includes(x))).at(-1);
    return [{ key: `m:${of}`, kind: "pair", name: g ? groupName(plan, g) : first[0].asm ? plan.assemblies?.[first[0].asm.of]?.name ?? "Baugruppe" : plan.parts[first[0].part].name, id: of, ids: ids(all), kids: [] }];
  }) }));
  return [...(planes.length ? [{ key: "planes", kind: "planes" as const, name: "Spiegelebenen", id: "", ids: [], kids: planes }] : []), ...level(plan, items)];
}
