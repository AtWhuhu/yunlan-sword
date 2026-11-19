import test from "node:test";
import assert from "node:assert/strict";
import { bindImportPicker } from "../src/file-import.js";
test("touch file import opens once on the activating click, regardless of RAF timing", () => {
  const handlers = {},
    events = [];
  let activated = false,
    opened = 0;
  const canvas = {
    addEventListener(name, callback) {
      handlers[name] = callback;
    },
  };
  const input = {
    click() {
      assert.equal(activated, true, "file picker needs transient activation");
      opened++;
    },
  };
  const picker = bindImportPicker(canvas, input, () => events);
  events.push({ type: "save" }, { type: "import" });
  handlers.pointerdown(); // Touch pointerdown does not yet have user activation.
  assert.equal(opened, 0);
  assert.deepEqual(events, [{ type: "save" }]);
  activated = true;
  handlers.click();
  assert.equal(opened, 1);
  handlers.click();
  assert.equal(opened, 1);
  activated = false;
  events.push({ type: "import" });
  handlers.pointerdown();
  handlers.pointercancel();
  activated = true;
  handlers.click();
  assert.equal(opened, 1);
  activated = false;
  picker.request();
  assert.equal(opened, 1);
  activated = true;
  handlers.click();
  assert.equal(opened, 2);
});
