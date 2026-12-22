import Link from "next/link";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { SelectField, TextArea, TextField } from "@/components/admin/form/fields";
import { saveTaskAction } from "@/modules/work/actions";
import { LIMITS, PRIORITY_LABELS, STATUS_LABELS } from "@/modules/work/constants";
import type { WsBusiness, WsCategory } from "@/modules/work/queries";
import { TASK_PRIORITIES, TASK_STATUSES, type workTasks } from "@/modules/work/schema";
import { RichText } from "./client";

type Task = typeof workTasks.$inferSelect;

/** Add or edit a task. Category options are grouped by business; the server checks they match. */
export function TaskForm({
  area,
  businesses,
  categories,
  task,
  defaultBusinessId,
  showNotes,
  cancelHref,
  today,
}: {
  area: "hub" | "admin";
  businesses: WsBusiness[];
  categories: WsCategory[];
  task?: Task;
  defaultBusinessId?: string;
  showNotes: boolean;
  cancelHref: string;
  today: string;
}) {
  const writable = businesses.filter((b) => !b.archivedAt && b.access !== "read");
  const bizId = task?.businessId ?? (writable.some((b) => b.id === defaultBusinessId) ? defaultBusinessId : writable[0]?.id) ?? "";
  return (
    <EditorForm action={saveTaskAction} aria-label={task ? "Edit task" : "New task"}>
      <input type="hidden" name="id" value={task?.id ?? ""} />
      <input type="hidden" name="area" value={area} />
      <div className="a-fields">
        <SelectField name="businessId" label="Business" required defaultValue={bizId} options={writable.map((b) => ({ value: b.id, label: b.name }))} />
        <div className="field">
          <label htmlFor="w-cat">Category</label>
          <select id="w-cat" className="input" name="categoryId" defaultValue={task?.categoryId ?? ""}>
            <option value="">No category</option>
            {writable.map((b) => (
              <optgroup key={b.id} label={b.name}>
                {categories
                  .filter((c) => c.businessId === b.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <span className="a-hint">Pick a category from the same business.</span>
        </div>
        <TextField name="title" label="Title" required defaultValue={task?.title} maxLength={LIMITS.taskTitle} />
        <RichText name="description" label="Description" defaultValue={task?.description ?? ""} />
        {showNotes ? <TextArea name="notes" label="Private notes" hint="Only people who can edit this business see these." defaultValue={task?.notes} rows={3} maxLength={LIMITS.notes} /> : null}
        <div className="a-row2">
          <SelectField name="priority" label="Priority" defaultValue={task?.priority ?? "normal"} options={TASK_PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))} />
          {task ? null : <SelectField name="status" label="Status" defaultValue="todo" options={TASK_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />}
        </div>
        <div className="a-row2">
          <TextField name="createdDate" type="date" label="Created" defaultValue={task?.createdDate ?? today} />
          <TextField name="startDate" type="date" label="Start" defaultValue={task?.startDate} />
        </div>
        <TextField name="deadline" type="date" label="Deadline" defaultValue={task?.deadline} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <SubmitButton intent="save">{task ? "Save task" : "Add task"}</SubmitButton>
          <Link className="btn bs a-btn" href={cancelHref}>
            Cancel
          </Link>
        </div>
      </div>
    </EditorForm>
  );
}
