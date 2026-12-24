import { useEffect } from "react";

let unsavedForms = 0;

export function hasUnsavedChanges(): boolean {
  return unsavedForms > 0;
}

/** Mark a form as unsaved, so leaving the screen or closing the page asks first. */
export function useLeaveWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    unsavedForms += 1;
    return () => {
      window.removeEventListener("beforeunload", warn);
      unsavedForms -= 1;
    };
  }, [unsaved]);
}
