import type { Catalog } from "@oh-my-tools/core";

/**
 * A catalog that can be rebuilt in place. `createCatalog` reads `config.toml` once (the hidden sources), so a long-lived
 * server rebuilds it after `manage_preferences` changed the sources and the change shows in the next `find`.
 */
export function createReloadableCatalog(make: () => Catalog): { catalog: Catalog; reload(): void } {
  let current = make();
  const catalog: Catalog = {
    get paths() {
      return current.paths;
    },
    sync: (options) => current.sync(options),
    find: (query, context) => current.find(query, context),
    show: (id, options) => current.show(id, options),
    status: () => current.status(),
  };
  return {
    catalog,
    reload() {
      current = make();
    },
  };
}
