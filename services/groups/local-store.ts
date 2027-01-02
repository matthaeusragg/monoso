import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyGroups, type GroupCache } from './cache';
import { groupSecrets } from './credentials';

const stores = new Map<string, GroupStore>();

class GroupStore {
  private cache: GroupCache | null = null;
  private writes = Promise.resolve();
  private listeners = new Set<() => void>();

  constructor(readonly scope: string) {}

  private get key() { return `monoso.groups.v1.${this.scope}`; }

  private serialize<T>(task: () => Promise<T>) {
    const work = this.writes.then(task);
    this.writes = work.then(() => {}, () => {});
    return work;
  }

  private show(cache: GroupCache) {
    this.cache = cache;
    for (const listener of this.listeners) listener();
  }

  open() {
    return this.serialize(async () => {
      if (!this.cache) {
        const saved = await AsyncStorage.getItem(this.key);
        this.show(saved ? JSON.parse(saved) as GroupCache : emptyGroups);
      }
    });
  }

  get = () => this.cache;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  update(revise: (cache: GroupCache) => GroupCache | Promise<GroupCache>) {
    return this.serialize(async () => {
      if (!this.cache) throw new Error('Your groups are still loading.');
      const next = await revise(this.cache);
      if (next === this.cache) return;
      await AsyncStorage.setItem(this.key, JSON.stringify(next));
      this.show(next);
    });
  }

  async clear() {
    await this.open();
    await this.serialize(async () => {
      const current = this.cache ?? emptyGroups;
      await Promise.all([...current.shareKeys, ...current.links.map(link => link.id)]
        .map(id => groupSecrets.remove(this.scope, id)));
      await AsyncStorage.removeItem(this.key);
      this.show(emptyGroups);
    });
    stores.delete(this.scope);
  }
}

export function groupStore(scope: string) {
  let store = stores.get(scope);
  if (!store) {
    store = new GroupStore(scope);
    stores.set(scope, store);
  }
  return store;
}
