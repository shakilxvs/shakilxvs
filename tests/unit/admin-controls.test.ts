import { describe, expect, it } from "vitest";
import { parseConfirm } from "@/components/admin/controls/confirm";
import { formatDate, parseDate } from "@/components/admin/controls/date-input";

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
