import assert from "node:assert/strict";
import { test } from "node:test";
import { toast } from "../src/components/ui/toast-stack";

test("updating upload progress never recreates a dismissed notification", () => {
  const id = toast.loading("Uploading", { duration: Infinity });
  assert.equal(toast.update(id, "Uploading 30%", { type: "loading" }), true);
  toast.dismiss(id);
  assert.equal(toast.update(id, "Uploading 70%", { type: "loading" }), false);
  assert.equal(toast.update(id, "Uploaded", { type: "success", duration: 4000 }), false);
  assert.equal(toast.update("missing-upload", "Uploading", { type: "loading" }), false);
});
