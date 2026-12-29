import { describe, expect, it, vi } from "vitest";
import { getFeeReportFilterLabels } from "./SuperAdminPortal";

vi.mock("./api", () => ({ apiBase: "http://localhost:4000" }));

describe("fee report filter labels", () => {
  const colleges = [{ id: "c1", name: "Main College", branches: [{ id: "b1", name: "North Branch" }] }];

  it("uses the selected college, branch and academic year", () => {
    expect(getFeeReportFilterLabels(colleges, "c1", "b1", "2026-2027")).toEqual({
      college: "Main College",
      branch: "North Branch",
      academicYear: "2026-2027",
    });
  });

  it("labels unfiltered fields as All and does not mislabel unknown selections", () => {
    expect(getFeeReportFilterLabels(colleges, "", "", "")).toEqual({
      college: "All",
      branch: "All",
      academicYear: "All",
    });
    expect(getFeeReportFilterLabels(colleges, "missing", "unknown", "2026-2027")).toEqual({
      college: "missing",
      branch: "unknown",
      academicYear: "2026-2027",
    });
  });
});
