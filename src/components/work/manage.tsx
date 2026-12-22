import Link from "next/link";
import { EditorForm, SubmitButton } from "@/components/admin/form/editor-form";
import { CheckboxField, TextArea, TextField } from "@/components/admin/form/fields";
import { EmptyState, StatusPill } from "@/components/admin/ui";
import { canCreateBusiness, canEditBusiness, canManageWorkspace, canWriteBusiness } from "@/modules/work/access";
import {
  archiveBusinessAction,
  deleteBusinessAction,
  deleteCategoryAction,
  moveBusinessAction,
  moveCategoryAction,
  saveBusinessAction,
  saveCategoryAction,
} from "@/modules/work/actions";
import { LIMITS } from "@/modules/work/constants";
import type { Workspace, WsBusiness, WsCategory } from "@/modules/work/queries";
import type { WorkActor } from "@/modules/work/service";
import { websiteHost } from "@/modules/work/text";
import { workHref, type Params } from "./bits";

/** Businesses (add, edit, archive, reorder) and their categories. */

function BusinessForm({ b }: { b?: WsBusiness }) {
  return (
    <EditorForm action={saveBusinessAction} aria-label={b ? `Edit ${b.name}` : "Add a business"}>
      <input type="hidden" name="id" value={b?.id ?? ""} />
      <div className="a-fields">
        <TextField name="name" label="Name" required defaultValue={b?.name} maxLength={LIMITS.businessName} />
        <TextField name="websiteUrl" label="Website" hint="Optional. https:// is added if missing." defaultValue={b?.websiteUrl} maxLength={500} />
        <TextArea
          name="notificationEmails"
          label="Notification emails"
          hint="Up to 10 addresses, separated by commas or new lines. They get task added, in progress, done and delayed emails."
          defaultValue={b?.notificationEmails.join("\n")}
          rows={3}
          maxLength={2000}
        />
        <CheckboxField name="emailNotifications" label="Send email updates for this business" defaultChecked={b ? b.emailNotifications : true} />
        <div>
          <SubmitButton intent="save">{b ? "Save business" : "Add business"}</SubmitButton>
        </div>
      </div>
    </EditorForm>
  );
}

export function BusinessesView({ actor, ws, base, params }: { actor: WorkActor; ws: Workspace; base: string; params: Params }) {
  const v = actor.viewer;
  const editing = ws.businesses.find((b) => b.id === params.edit && canEditBusiness(v, b));
  const counts = new Map<string, { open: number; total: number }>();
  for (const t of ws.tasks) {
    const c = counts.get(t.businessId) ?? { open: 0, total: 0 };
    c.total++;
    if (t.status !== "done") c.open++;
    counts.set(t.businessId, c);
  }
  const owner = canManageWorkspace(v);
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {editing ? (
        <section className="a-card" aria-label="Edit business">
          <div className="a-card-h">
            <h2>Edit {editing.name}</h2>
            <Link className="btn bs a-btn" href={workHref(base, { view: "businesses" })}>
              Done
            </Link>
          </div>
          <div className="a-card-b">
            <BusinessForm b={editing} />
          </div>
        </section>
      ) : null}

      <section className="a-card" aria-label="Businesses">
        <div className="a-card-h">
          <h2>Businesses</h2>
        </div>
        {ws.businesses.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Email updates</th>
                  <th>Tasks</th>
                  <th>State</th>
                  <th>
                    <span className="a-hint">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ws.businesses.map((b, i) => {
                  const c = counts.get(b.id);
                  return (
                    <tr key={b.id}>
                      <td>
                        <Link href={b.archivedAt ? workHref(base, { view: "businesses" }) : workHref(base, { business: b.id })}>{b.name}</Link>
                        {b.websiteUrl ? <div className="a-sub">{websiteHost(b.websiteUrl)}</div> : null}
                      </td>
                      <td>{b.emailNotifications ? `${b.notificationEmails.length} address${b.notificationEmails.length === 1 ? "" : "es"}` : "Off"}</td>
                      <td>{b.archivedAt ? "—" : `${c?.open ?? 0} open / ${c?.total ?? 0}`}</td>
                      <td>{b.archivedAt ? <StatusPill status="archived" /> : b.access === "read" ? <StatusPill status="hidden" label="Read-only" /> : <StatusPill status="active" />}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {owner ? (
                            <>
                              <EditorForm action={moveBusinessAction} aria-label={`Move ${b.name} up`}>
                                <input type="hidden" name="id" value={b.id} />
                                <input type="hidden" name="dir" value="-1" />
                                {i > 0 ? (
                                  <button className="a-icon-btn" type="submit" aria-label={`Move ${b.name} up`}>
                                    ↑
                                  </button>
                                ) : null}
                              </EditorForm>
                              <EditorForm action={moveBusinessAction} aria-label={`Move ${b.name} down`}>
                                <input type="hidden" name="id" value={b.id} />
                                <input type="hidden" name="dir" value="1" />
                                {i < ws.businesses.length - 1 ? (
                                  <button className="a-icon-btn" type="submit" aria-label={`Move ${b.name} down`}>
                                    ↓
                                  </button>
                                ) : null}
                              </EditorForm>
                            </>
                          ) : null}
                          {canEditBusiness(v, b) ? (
                            <Link className="btn bs a-btn a-btn-sm" href={workHref(base, { view: "businesses", edit: b.id })}>
                              Edit
                            </Link>
                          ) : null}
                          {!b.archivedAt ? (
                            <Link className="btn bs a-btn a-btn-sm" href={workHref(base, { view: "categories", business: b.id })}>
                              Categories
                            </Link>
                          ) : null}
                          {owner ? (
                            <EditorForm action={archiveBusinessAction} aria-label={b.archivedAt ? `Restore ${b.name}` : `Archive ${b.name}`}>
                              <input type="hidden" name="id" value={b.id} />
                              {b.archivedAt ? null : <input type="hidden" name="archived" value="on" />}
                              <SubmitButton intent="archive" variant="bs" confirm={b.archivedAt ? undefined : `Archive ${b.name}? It becomes read-only and members stop seeing it.`}>
                                {b.archivedAt ? "Restore" : "Archive"}
                              </SubmitButton>
                            </EditorForm>
                          ) : null}
                          {owner && !b.archivedAt && !(c?.total ?? 0) ? (
                            <EditorForm action={deleteBusinessAction} aria-label={`Delete ${b.name}`}>
                              <input type="hidden" name="id" value={b.id} />
                              <SubmitButton intent="delete" variant="bs" confirm={`Delete ${b.name}? It has no tasks. This can't be undone.`}>
                                Delete
                              </SubmitButton>
                            </EditorForm>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="a-card-b">
            <p className="a-hint" style={{ margin: 0 }}>
              No businesses yet.
            </p>
          </div>
        )}
      </section>

      {canCreateBusiness(v) && !editing ? (
        <section className="a-card" aria-label="Add a business">
          <div className="a-card-h">
            <h2>Add a business</h2>
          </div>
          <div className="a-card-b">
            <p className="a-hint" style={{ marginTop: 0 }}>
              New businesses start with the 32 default categories.{v.isOwner ? "" : " A business you add is visible to you and the owner."}
            </p>
            <BusinessForm />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function CategoryForm({ businessId, c }: { businessId: string; c?: WsCategory }) {
  return (
    <EditorForm action={saveCategoryAction} aria-label={c ? `Edit ${c.name}` : "Add a category"}>
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <input type="hidden" name="businessId" value={businessId} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}>
        <div className="field" style={{ flex: "1 1 180px" }}>
          <label htmlFor={`cn-${c?.id ?? "new"}`}>Name</label>
          <input id={`cn-${c?.id ?? "new"}`} className="input" name="name" defaultValue={c?.name} maxLength={LIMITS.categoryName} required />
        </div>
        <div className="field" style={{ width: 150 }}>
          <label htmlFor={`ci-${c?.id ?? "new"}`}>Icon key</label>
          <input id={`ci-${c?.id ?? "new"}`} className="input" name="icon" defaultValue={c?.icon ?? "tag"} maxLength={40} pattern="[a-z0-9-]{1,40}" />
        </div>
        <div className="field" style={{ width: 90 }}>
          <label htmlFor={`cc-${c?.id ?? "new"}`}>Colour</label>
          <input id={`cc-${c?.id ?? "new"}`} className="input" type="color" name="color" defaultValue={c?.color ?? "#668575"} style={{ padding: 4, minHeight: 44 }} />
        </div>
        <SubmitButton intent="save" variant={c ? "bs" : "bp"}>
          {c ? "Save" : "Add category"}
        </SubmitButton>
      </div>
    </EditorForm>
  );
}

export function CategoriesView({ actor, ws, base, params }: { actor: WorkActor; ws: Workspace; base: string; params: Params }) {
  const b = ws.businesses.find((x) => x.id === params.business && !x.archivedAt);
  if (!b) {
    return (
      <EmptyState href={workHref(base, { view: "businesses" })} cta="Back to businesses">
        Pick a business to manage its categories.
      </EmptyState>
    );
  }
  const write = canWriteBusiness(actor.viewer, b);
  const cats = ws.categories.filter((c) => c.businessId === b.id);
  const used = new Map<string, number>();
  for (const t of ws.tasks) if (t.categoryId) used.set(t.categoryId, (used.get(t.categoryId) ?? 0) + 1);
  return (
    <section className="a-card" aria-label={`${b.name} categories`}>
      <div className="a-card-h">
        <h2>{b.name}: categories</h2>
        <Link className="btn bs a-btn" href={workHref(base, { business: b.id })}>
          Back to tasks
        </Link>
      </div>
      <div className="a-card-b">
        {cats.length ? (
          <ul className="w-cats">
            {cats.map((c, i) => (
              <li key={c.id}>
                <span className="w-swatch" style={{ background: c.color }} aria-hidden="true" />
                {write ? (
                  <>
                    <div style={{ flex: "1 1 420px" }}>
                      <CategoryForm businessId={b.id} c={c} />
                    </div>
                    <span className="a-hint">{used.get(c.id) ?? 0} tasks</span>
                    <EditorForm action={moveCategoryAction} aria-label={`Move ${c.name} up`}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="dir" value="-1" />
                      <button className="a-icon-btn" type="submit" disabled={i === 0} aria-label={`Move ${c.name} up`}>
                        ↑
                      </button>
                    </EditorForm>
                    <EditorForm action={moveCategoryAction} aria-label={`Move ${c.name} down`}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="dir" value="1" />
                      <button className="a-icon-btn" type="submit" disabled={i === cats.length - 1} aria-label={`Move ${c.name} down`}>
                        ↓
                      </button>
                    </EditorForm>
                    <EditorForm action={deleteCategoryAction} aria-label={`Delete ${c.name}`}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton intent="delete" variant="bs" confirm={`Delete ${c.name}? Its tasks stay in ${b.name} without a category.`}>
                        Delete
                      </SubmitButton>
                    </EditorForm>
                  </>
                ) : (
                  <>
                    <strong>{c.name}</strong>
                    <span className="a-hint">{used.get(c.id) ?? 0} tasks</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="a-hint">No categories.</p>
        )}
        {write ? (
          <div style={{ marginTop: 16 }}>
            <h3 style={{ fontSize: 15, margin: "0 0 8px" }}>Add a category</h3>
            <CategoryForm businessId={b.id} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
