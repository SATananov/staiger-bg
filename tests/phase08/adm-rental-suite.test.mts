import test from "node:test";
import assert from "node:assert/strict";
import { RENTAL_KINDS, RENTAL_FIELDS } from "../../src/lib/admin/rental-documents.ts";
import { fieldsFor, rentalWords } from "../../src/lib/admin/rental-document-labels.ts";

test("Every rental document has localized labels and supported fields", () => {
  for (const language of ["bg-BG","en-GB","el-GR","sr-Latn-RS"]) {
    const words = rentalWords(language);
    for (const kind of RENTAL_KINDS) {
      assert.ok(words.types[kind]);
      assert.ok(fieldsFor[kind].includes("date"));
      for (const field of fieldsFor[kind]) {
        assert.ok(RENTAL_FIELDS.includes(field));
        assert.ok(words.fields[field]);
      }
    }
  }
});
