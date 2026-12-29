/** Fields to type or choose in; not the read only and disabled ones, checkboxes and MUI's hidden inputs. */
const ENTRY_FIELDS = ["input:not([type=checkbox])", "textarea"]
  .map((field) => `${field}:not([readonly]):not([disabled]):not([aria-hidden=true])`)
  .join(",");

/**
 * Moves the focus from the field that has it to the next one to fill in inside `form`.
 * Waits for the choice just made to be applied: it can enable or disable the next field.
 */
export function focusNextField(form: HTMLElement | null): void {
  setTimeout(() => {
    const fields = Array.from(form?.querySelectorAll<HTMLElement>(ENTRY_FIELDS) ?? []);
    const current = fields.indexOf(document.activeElement as HTMLElement);
    if (current >= 0) fields[current + 1]?.focus();
  }, 0);
}
