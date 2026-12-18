import type { CloudCatalog } from "./model";
import type { EquipmentCategory } from "../../types/equipment";

export function cloudCoverCandidates(catalog: CloudCatalog, categories: readonly EquipmentCategory[]): Record<string,string[]> {
  return Object.fromEntries(categories.map(category => [
    `${category.kind}:${category.id}`,
    catalog.offers.filter(o => o.machine.kind === category.kind && o.machine.categoryId === category.id)
      .slice(0,3).map(o => o.machine.id),
  ]));
}
