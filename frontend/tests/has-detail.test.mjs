import test from "node:test";
import assert from "node:assert/strict";
import { hasDetail } from "../src/lib/has-detail.ts";

test("omit unannounced details but preserve explicit values", () => {
  for (const value of [null, undefined, "", "  ", "اعلام نشده", "اعلام‌نشده است.", "—", "نامشخص", "N/A"]) {
    assert.equal(hasDetail(value), false);
  }
  for (const value of [0, "۰", "اقتصادی", "9760", "۳۰ کیلوگرم"]) {
    assert.equal(hasDetail(value), true);
  }
});
