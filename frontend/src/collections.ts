/**
 * The owner's own groups of stores. They stay in this browser and in the backup file, and the private page joins them between devices.
 * A deleted group stays as an empty mark, so that joining an older copy does not bring it back.
 */
import { load, save } from "./store";

export interface Collection {
  id: string;
  name: string;
  stores: string[];
  createdAt: string;
  updatedAt: string;
  deleted?: true;
}

const all = load<Collection[]>("collections", []);
export const collections = (): Collection[] => all.filter((c) => !c.deleted);
export const collectionsOf = (store: string): Collection[] => collections().filter((c) => c.stores.includes(store));

function change(id: string, over: Partial<Collection>): boolean {
  const i = all.findIndex((c) => c.id === id);
  if (i < 0) return false;
  all[i] = { ...all[i]!, ...over, updatedAt: new Date().toISOString() };
  return save("collections", all);
}
export function addCollection(name: string, stores: string[]): boolean {
  const now = new Date().toISOString();
  all.push({ id: crypto.randomUUID(), name, stores, createdAt: now, updatedAt: now });
  return save("collections", all);
}
export function setMember(id: string, store: string, on: boolean): boolean {
  const found = all.find((c) => c.id === id);
  if (!found) return false;
  const rest = found.stores.filter((s) => s !== store);
  return change(id, { stores: on ? [...rest, store] : rest });
}
export const renameCollection = (id: string, name: string): boolean => change(id, { name });
export const removeCollection = (id: string): boolean => change(id, { name: "", stores: [], deleted: true });

/** Of two copies of a collection, the one that was changed later wins. */
export function joined(mine: Collection[], theirs: Collection[]): Collection[] {
  const found = new Map(mine.map((c) => [c.id, c]));
  for (const c of theirs) if ((found.get(c.id)?.updatedAt ?? "") < c.updatedAt) found.set(c.id, c);
  return [...found.values()];
}
