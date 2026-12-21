/** The attendance setup endpoint labels a sub-department "SUB (DEPARTMENT)"; the calendar list, its
 *  filter and the Mark Attendance department dropdown show the plain sub-department name. */
export const subDeptName = (label: string) => label.replace(/\s*\([^()]*\)\s*$/, "").trim();
