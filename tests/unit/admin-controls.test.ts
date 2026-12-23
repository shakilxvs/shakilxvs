import { describe, expect, it } from "vitest";
import { parseConfirm } from "@/components/admin/controls/confirm";
import { formatDate, parseDate } from "@/components/admin/controls/date-input";
import { formatTime, parseTime } from "@/components/admin/controls/date-time-input";

describe("confirm dialog wording", () => {
  it("splits a question into title and body and names the button by its verb", () => {
    const o = parseConfirm("Delete this role for good? This can't be undone.");
    expect(o).toMatchObject({ title: "Delete this role for good?", body: "This can't be undone.", confirmLabel: "Delete", tone: "danger" });
  });

  it("keeps reversible actions calm", () => {
    expect(parseConfirm("Archive this client? You can restore them later.")).toMatchObject({ confirmLabel: "Archive", tone: "default" });
    expect(parseConfirm("Close this role? Applicants are kept.")).toMatchObject({ confirmLabel: "Close", tone: "default" });
  });

  it("falls back to Continue when the question does not start with a verb", () => {
    expect(parseConfirm("Are you sure?").confirmLabel).toBe("Continue");
    expect(parseConfirm("Take all 4 sample items off the site? Nothing is deleted.").confirmLabel).toBe("Take");
  });

  it("takes explicit options as given and infers danger from the label", () => {
    expect(parseConfirm({ title: "Remove samples?", confirmLabel: "Remove samples" }).tone).toBe("danger");
    expect(parseConfirm({ title: "Replace the message?", confirmLabel: "Replace" })).toMatchObject({ tone: "default", body: "", cancelLabel: "Cancel" });
  });
});

describe("date field parsing", () => {
  it("reads the forms people type", () => {
    expect(parseDate("2026-01-02")).toBe("2026-01-02");
    expect(parseDate("2/1/2026")).toBe("2026-01-02");
    expect(parseDate("2 Jan 2026")).toBe("2026-01-02");
    expect(parseDate("January 2, 2026")).toBe("2026-01-02");
  });

  it("refuses impossible dates and noise", () => {
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("31/4/2026")).toBeNull();
    expect(parseDate("soon")).toBeNull();
    expect(parseDate("")).toBeNull();
  });

  it("shows stored dates in the console's style", () => {
    expect(formatDate("2026-01-02")).toBe("2 Jan 2026");
    expect(formatDate("")).toBe("");
  });
});

describe("time field parsing", () => {
  it("reads the common ways of writing a time", () => {
    expect(parseTime("14:30")).toBe("14:30");
    expect(parseTime("2:30 pm")).toBe("14:30");
    expect(parseTime("2pm")).toBe("14:00");
    expect(parseTime("12 am")).toBe("00:00");
    expect(parseTime("12:15 p.m.")).toBe("12:15");
    expect(parseTime("930")).toBe("09:30");
    expect(parseTime("9")).toBe("09:00");
  });
  it("refuses what is not a time", () => {
    expect(parseTime("25:00")).toBeNull();
    expect(parseTime("10:75")).toBeNull();
    expect(parseTime("13 pm")).toBeNull();
    expect(parseTime("soon")).toBeNull();
    expect(parseTime("")).toBeNull();
  });
  it("shows a 12-hour clock", () => {
    expect(formatTime("00:05")).toBe("12:05 am");
    expect(formatTime("12:00")).toBe("12:00 pm");
    expect(formatTime("23:30")).toBe("11:30 pm");
  });
});
