import { describe, expect, test } from "@jest/globals";
import { Category } from "@/types/models";
import { categoriesInDraftOrder } from "@/functions/category-ordering";

const category = (id: string, name = id): Category => ({
  id,
  name,
  color: "#000000",
  keywords: [],
});

describe("categoriesInDraftOrder", () => {
  test("returns the source list when there is no local draft", () => {
    const categories = [category("a"), category("b")];

    expect(categoriesInDraftOrder(categories, null)).toBe(categories);
  });

  test("applies a local reorder using the latest category objects", () => {
    const updatedA = category("a", "Updated A");
    const categories = [updatedA, category("b")];

    const result = categoriesInDraftOrder(categories, ["b", "a"]);

    expect(result.map(({ id }) => id)).toEqual(["b", "a"]);
    expect(result[1]).toBe(updatedA);
  });

  test("drops removed ids and appends newly added categories", () => {
    const categories = [category("a"), category("c")];

    const result = categoriesInDraftOrder(categories, ["a", "missing"]);

    expect(result.map(({ id }) => id)).toEqual(["a", "c"]);
  });
});
