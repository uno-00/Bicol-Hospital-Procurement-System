import type { AnyRecord } from "@/mock/types";

/**
 * Read access to the loaded store for modules the store's seed data imports
 * (the supplier directory, the supplier rules). The store registers its reader
 * when it loads; a direct import of the store from those modules would be a
 * cycle that fails at module evaluation. Until a reader is registered, every
 * collection reads as empty.
 */
let reader: ((name: string) => AnyRecord[]) | null = null;

export function registerCollectionReader(read: (name: string) => AnyRecord[]): void {
  reader = read;
}

export function loadedCollection(name: string): AnyRecord[] {
  return reader ? reader(name) : [];
}
