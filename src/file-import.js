// Native pickers must open inside a trusted click, not the animation loop.
// On touch devices pointerdown can precede transient user activation.
export function bindImportPicker(canvas, input, getEvents) {
  let requested = false;
  function collect() {
    const events = getEvents();
    for (let i = events.length - 1; i >= 0; i--) {
      if (events[i].type !== "import") continue;
      events.splice(i, 1);
      requested = true;
    }
  }
  // Registered after the game's pointerdown handler so its action is available
  // even when pointerdown and click both happen before the next animation frame.
  canvas.addEventListener("pointerdown", collect);
  canvas.addEventListener("pointercancel", () => {
    requested = false;
  });
  canvas.addEventListener("click", () => {
    collect();
    if (!requested) return;
    requested = false;
    input.click();
  });
  return {
    request() {
      requested = true;
    },
  };
}
