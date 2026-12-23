import Dexie, { type DexieOptions, type EntityTable } from 'dexie';
import type { Favorite, Lot, Operation, Plan, Settings } from '../domain/types';
import type { RoughIngredient, RoughMeal } from '../domain/source-types';
import type { Backup } from '../services/storage';
import { writeIngredientUsage } from '../services/ingredient-usage';
export class FridgeDB extends Dexie {
  inventoryLots!: EntityTable<Lot, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  mealPlans!: EntityTable<Plan, 'id'>;
  favorites!: EntityTable<Favorite, 'id'>;
  inventoryOperations!: EntityTable<Operation, 'id'>;
  meta!: EntityTable<{ key: string; value: number }, 'key'>;
  roughIngredients!: EntityTable<RoughIngredient, 'id'>;
  roughMeals!: EntityTable<RoughMeal, 'id'>;
  constructor(name = 'fridge-menu-db', options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      inventoryLots: 'id, ingredientId, plannedUseDate',
      settings: 'id',
      mealPlans: 'id, status, createdAt',
      favorites: 'id, createdAt',
      inventoryOperations: 'id, planId, &reversalOf',
      meta: 'key',
    });
    this.version(2).stores({
      roughIngredients: 'id, ingredientId',
      roughMeals: 'id, status, createdAt',
    });
  }
}
// No native browser database is opened. This is a transient view of server data.
export let db = new FridgeDB();
let initialization: Promise<void> | undefined;
export async function createMemoryDatabase(name: string) {
  const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb');
  const factory = new IDBFactory();
  Dexie.dependencies.indexedDB = factory;
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  const memory = new FridgeDB(name, { indexedDB: factory, IDBKeyRange });
  let descriptor: PropertyDescriptor | undefined;
  try {
    void globalThis.indexedDB;
  } catch {
    descriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
  }
  try {
    await memory.open();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'indexedDB', descriptor);
  }
  return memory;
}
export function initializeDatabase(): Promise<void> {
  initialization ??= (async () => {
    db = await createMemoryDatabase('shiwei-account-view');
  })();
  return initialization;
}
export async function hydrateAccountSnapshot(backup: Backup, dataEpoch: number, database = db) {
  await database.transaction('rw', database.tables, async () => {
    for (const table of database.tables) await table.clear();
    await database.inventoryLots.bulkAdd(backup.inventoryLots);
    await database.settings.put(backup.settings);
    await database.mealPlans.bulkAdd(backup.mealPlans);
    await database.favorites.bulkAdd(backup.favorites);
    await database.inventoryOperations.bulkAdd(backup.inventoryOperations);
    await database.roughIngredients.bulkAdd(backup.roughIngredients);
    await database.roughMeals.bulkAdd(backup.roughMeals);
    await writeIngredientUsage(backup.ingredientUsage || {}, database);
    await database.meta.bulkPut([
      { key: 'dataEpoch', value: dataEpoch },
      { key: 'uiMode', value: backup.preferredMode === 'fine' ? 1 : 0 },
    ]);
  });
}
export async function clearAccountMemory() {
  if (initialization) {
    await initialization;
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
    });
  }
}
export async function epoch(database = db) {
  return (await database.meta.get('dataEpoch'))?.value || 0;
}
export async function bump(database = db) {
  await database.meta.put({ key: 'dataEpoch', value: (await epoch(database)) + 1 });
}
