import { describe, expect, it } from "vitest";
import { buildAttendanceRegisterQuery } from "@/utils/hrmsService";
import {
  ATT_TYPE_LABELS,
  attTypeLabel,
  checklistFilterSchema,
  excelFilename,
  mapReportRows,
} from "./checklistUtils";
import type { AttendanceReportRow } from "../types/attendanceChecklistTypes";

const makeRow = (overrides: Partial<AttendanceReportRow> = {}): AttendanceReportRow => ({
  id: 1,
  emp_code: "E001",
  eb_id: 10,
  emp_name: "Ravi Kumar",
  department_name: "Spinning",
  designation_name: "Operator",
  shift_name: "A",
  attendance_date: "2026-06-01",
  attendance_time: "08:01:23",
  exit_time: "",
  status: "Face",
  att_type: "R",
  shift_hours: 8,
  working_hours: 8,
  idle_hours: 0,
  has_photo: true,
  machine_nos: "",
  remarks: "",
  sub_dept_code: "05",
  grade_name: "MIIL-WORKMEN",
  emp_group: "01 - PERMANENT",
  main_shift: "A",
  occu_code: "0501",
  user_name: "",
  status_id: 3,
  ...overrides,
});

describe("buildAttendanceRegisterQuery", () => {
  it("always includes from_date and to_date", () => {
    const qs = buildAttendanceRegisterQuery({
      from_date: "2026-06-01",
      to_date: "2026-06-12",
    });
    expect(qs).toBe("from_date=2026-06-01&to_date=2026-06-12");
  });

  it("includes optional filters only when set, and encodes values", () => {
    const qs = buildAttendanceRegisterQuery({
      from_date: "2026-06-01",
      to_date: "2026-06-12",
      branch_id: 4,
      department_id: "",
      designation_id: undefined,
      shift_name: "A Spell",
      att_type: "R",
      emp_code: "",
      emp_name: "Ravi Kumar",
    });
    const params = new URLSearchParams(qs);
    expect(params.get("branch_id")).toBe("4");
    expect(params.get("shift_name")).toBe("A Spell");
    expect(params.get("att_type")).toBe("R");
    expect(params.get("emp_name")).toBe("Ravi Kumar");
    expect(params.has("department_id")).toBe(false);
    expect(params.has("designation_id")).toBe(false);
    expect(params.has("emp_code")).toBe(false);
  });

  it("omits a numeric-zero branch_id", () => {
    const qs = buildAttendanceRegisterQuery({
      from_date: "2026-06-01",
      to_date: "2026-06-12",
      branch_id: 0,
    });
    expect(new URLSearchParams(qs).has("branch_id")).toBe(false);
  });
});

describe("attTypeLabel", () => {
  it("maps known codes", () => {
    expect(ATT_TYPE_LABELS.R).toBe("Regular");
    expect(attTypeLabel("O")).toBe("OT");
    expect(attTypeLabel("C")).toBe("Cash");
  });

  it("passes unknown codes through unchanged", () => {
    expect(attTypeLabel("X")).toBe("X");
  });
});

describe("mapReportRows", () => {
  it("returns an empty array for empty input", () => {
    expect(mapReportRows([])).toEqual([]);
  });

  it("maps backend fields to the checklist columns", () => {
    const [row] = mapReportRows([
      makeRow({
        emp_name: "Ravi  Kumar ",
        attendance_time: "8:01:23",
        idle_hours: 1.5,
        machine_nos: "S409, S410",
        user_name: "Franco Ghosh",
      }),
    ]);
    expect(row).toEqual({
      id: 1,
      ecode: "E001",
      ename: "Ravi Kumar",
      grade: "MIIL-WORKMEN",
      egroup: "01 - PERMANENT",
      wdate: "2026-06-01",
      shift: "A",
      spell: "A",
      wtime: "08:01:23",
      workHrs: 8,
      gatePassHrs: 1.5,
      attType: "Regular",
      deptCode: "05",
      deptName: "Spinning",
      occuCode: "0501",
      occuName: "Operator",
      machineCodes: "S409, S410",
      userName: "Franco Ghosh",
      status: "Approved",
    });
  });

  it("shows W TIME in IST when the server sends it", () => {
    const [row] = mapReportRows([
      makeRow({ attendance_time: "2:11:08", attendance_time_ist: "7:41:08" }),
    ]);
    expect(row.wtime).toBe("07:41:08");
  });

  it("gives leave rows (id 0) unique negative ids", () => {
    const rows = mapReportRows([makeRow({ id: 0, att_type: "L" }), makeRow({ id: 0, att_type: "L" }), makeRow({ id: 9 })]);
    expect(rows.map((r) => r.id)).toEqual([-1, -2, 9]);
    expect(rows[0].attType).toBe("Leave");
  });

  it("defaults blank fields safely", () => {
    const [row] = mapReportRows([
      makeRow({
        shift_name: "",
        emp_name: "",
        att_type: "",
        attendance_time: "",
        working_hours: undefined as unknown as number,
        status_id: null,
      }),
    ]);
    expect(row.spell).toBe("");
    expect(row.ename).toBe("");
    expect(row.attType).toBe("Regular"); // blank code treated as R
    expect(row.wtime).toBe("");
    expect(row.workHrs).toBe(0);
    expect(row.machineCodes).toBe("");
    expect(row.status).toBe("");
  });
});

describe("checklistFilterSchema", () => {
  it("rejects missing dates and branch", () => {
    const res = checklistFilterSchema.safeParse({ from_date: "", to_date: "", branch_id: "" });
    expect(res.success).toBe(false);
  });

  it("rejects from_date after to_date", () => {
    const res = checklistFilterSchema.safeParse({
      from_date: "2026-06-12",
      to_date: "2026-06-01",
      branch_id: "4",
    });
    expect(res.success).toBe(false);
  });

  it("accepts a valid range", () => {
    const res = checklistFilterSchema.safeParse({
      from_date: "2026-06-01",
      to_date: "2026-06-12",
      branch_id: "4",
    });
    expect(res.success).toBe(true);
  });

  it("accepts a same-day range", () => {
    const res = checklistFilterSchema.safeParse({
      from_date: "2026-06-01",
      to_date: "2026-06-01",
      branch_id: "4",
    });
    expect(res.success).toBe(true);
  });
});

describe("excelFilename", () => {
  it("includes the searched range and no extension (exportRowsToExcel adds it)", () => {
    expect(excelFilename("2026-06-01", "2026-06-12")).toBe(
      "attendance-checklist_2026-06-01_2026-06-12",
    );
  });
});
