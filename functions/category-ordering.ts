import { Category } from "@/types/models";

/** Applies a local order draft to the current category data. */
export function categoriesInDraftOrder(
  categories: Category[],
  draftIds: string[] | null,
): Category[] {
  if (draftIds === null) return categories;

  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const ordered: Category[] = [];
  const orderedIds = new Set<string>();

  for (const id of draftIds) {
    const category = categoriesById.get(id);
    if (category && !orderedIds.has(id)) {
      ordered.push(category);
      orderedIds.add(id);
    }
  }

  return [
    ...ordered,
    ...categories.filter((category) => !orderedIds.has(category.id)),
  ];
}
