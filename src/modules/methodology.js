/**
 * Native <dialog closedby="any"> wiring with feature-detected fallbacks for:
 * 1) Invoker Commands (command="show-modal" / commandfor)
 * 2) Light-dismiss (closedby="any")
 */
export function initMethodologyDialog() {
  const dialog = document.getElementById("methodologyDialog");
  if (!dialog) return;

  // Fallback for browsers without native Invoker Commands support
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    const triggers = document.querySelectorAll(
      'button[command="show-modal"][commandfor="methodologyDialog"]'
    );
    for (const btn of triggers) {
      btn.addEventListener("click", () => {
        if (!dialog.open) dialog.showModal();
      });
    }
  }

  // Fallback for browsers without native closedby="any" light-dismiss
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    });
  }

  dialog.addEventListener("close", () => {
    dialog.returnValue = "";
  });
}
