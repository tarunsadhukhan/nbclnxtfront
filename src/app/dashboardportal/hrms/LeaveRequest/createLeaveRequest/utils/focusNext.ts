/** Fields to type or choose in; not the read only and disabled ones, checkboxes and MUI's hidden inputs. */
const ENTRY_FIELDS = ["input:not([type=checkbox])", "textarea"]
  .map((field) => `${field}:not([readonly]):not([disabled]):not([aria-hidden=true])`)
  .join(",");

const entryFields = (form: HTMLElement | null) =>
  Array.from(form?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(ENTRY_FIELDS) ?? []);

/** Focuses the field after the one that has the focus. */
function focusNext(form: HTMLElement | null): void {
  const fields = entryFields(form);
  const current = fields.findIndex((field) => field === document.activeElement);
  if (current >= 0) fields[current + 1]?.focus();
}

/**
 * Moves the focus from the field that has it to the next one to fill in inside `form`.
 * Waits for the choice just made to be applied: it can enable or disable the next field.
 */
export function focusNextField(form: HTMLElement | null): void {
  setTimeout(() => focusNext(form), 0);
}

/** As focusNextField, but to the first field of `form` that is still empty, if there is one. */
export function focusNextEmptyField(form: HTMLElement | null): void {
  setTimeout(() => {
    const empty = entryFields(form).find((field) => !field.value);
    if (empty) empty.focus();
    else focusNext(form);
  }, 0);
}
