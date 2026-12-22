"use client";

import { useId, useRef } from "react";
import type { FieldConfig, FieldType, ShowIf } from "@/lib/db/schema";
import {
  CONDITION_SOURCES,
  CURRENCIES,
  FILE_GROUPS,
  FILE_GROUP_KEYS,
  MAX_FILE_MB,
  MAX_FILES,
  MONEY_PERIODS,
  YES_NO,
  choiceLook,
  fieldWidth,
  fileGroups,
  isChoice,
  moneyCurrencies,
  moneyPeriods,
  ratingRange,
  takesAnswer,
} from "@/modules/recruitment/form-schema";
import { CAN_BE_HALF, HAS_PLACEHOLDER, KINDS, KIND_GROUPS, kindById, kindOf, starter } from "./field-types";

const PERIOD_LABELS: Record<(typeof MONEY_PERIODS)[number], string> = {
  hour: "Per hour",
  day: "Per day",
  week: "Per week",
  month: "Per month",
  year: "Per year",
  once: "In total",
};

/** Earliest or latest date: none, the day they apply, or a set date. */
function DateLimit({ label, value, onChange }: { label: string; value?: string; onChange: (v?: string) => void }) {
  const id = useId();
  const mode = !value ? "none" : value === "today" ? "today" : "date";
  return (
    <div className="field">
      <label htmlFor={`${id}-m`}>{label}</label>
      <div className="fb-inline">
        <select
          id={`${id}-m`}
          className="input"
          value={mode}
          onChange={(e) => onChange(e.target.value === "none" ? undefined : e.target.value === "today" ? "today" : new Date().toISOString().slice(0, 10))}
        >
          <option value="none">No limit</option>
          <option value="today">The day they apply</option>
          <option value="date">A set date</option>
        </select>
        {mode === "date" ? (
          <input className="input" type="date" aria-label={`${label}: date`} value={value} onChange={(e) => onChange(e.target.value || undefined)} />
        ) : null}
      </div>
    </div>
  );
}

/** Tick-box chips for a list of values; at least one stays ticked. */
function Chips<T extends string>({ legend, all, picked, label, onChange }: { legend: string; all: readonly T[]; picked: T[]; label: (v: T) => string; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="fb-types">
      <legend>{legend}</legend>
      <div className="fb-chips">
        {all.map((v) => {
          const on = picked.includes(v);
          return (
            <label key={v} className="fb-chip">
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  const next = on ? picked.filter((x) => x !== v) : all.filter((x) => x === v || picked.includes(x));
                  if (next.length) onChange(next);
                }}
              />
              {label(v)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export type Row = {
  uid: string;
  id?: string;
  key: string;
  /** New questions take their key from the label until the form is saved. */
  autoKey: boolean;
  type: FieldType;
  label: string;
  help: string;
  required: boolean;
  options: string[];
  config: FieldConfig;
};

/** Number input that stores undefined when empty. */
function NumberIn({ label, value, onChange, min, max, hint }: { label: string; value?: number; onChange: (v?: number) => void; min?: number; max?: number; hint?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <span id={`${id}-h`} className="a-hint">
          {hint}
        </span>
      ) : null}
      <input
        id={id}
        className="input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value ?? ""}
        aria-describedby={hint ? `${id}-h` : undefined}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    </div>
  );
}

/** Choices for single, dropdown and multiple choice: one input each, Enter adds the next. */
function Choices({ row, update }: { row: Row; update: (p: Partial<Row>) => void }) {
  const id = useId();
  const list = useRef<HTMLOListElement>(null);
  const focusAt = (i: number) => requestAnimationFrame(() => list.current?.querySelectorAll<HTMLInputElement>("input")[i]?.focus());
  const set = (i: number, value: string) => update({ options: row.options.map((o, j) => (j === i ? value : o)) });
  const filled = row.options.filter((o) => o.trim()).length;
  return (
    <div className="field">
      <span id={`${id}-l`}>Choices</span>
      <span id={`${id}-h`} className="a-hint">
        At least two. Press Enter for the next one.
      </span>
      <ol ref={list} className="fb-choices" aria-labelledby={`${id}-l`} aria-describedby={`${id}-h`}>
        {row.options.map((o, i) => (
          <li key={i}>
            <input
              className="input"
              value={o}
              maxLength={100}
              aria-label={`Choice ${i + 1}`}
              aria-invalid={!o.trim() && filled < 2 ? true : undefined}
              onChange={(e) => set(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (row.options.length >= 30) return;
                  update({ options: [...row.options.slice(0, i + 1), "", ...row.options.slice(i + 1)] });
                  focusAt(i + 1);
                } else if (e.key === "Backspace" && !o && row.options.length > 2) {
                  e.preventDefault();
                  update({ options: row.options.filter((_, j) => j !== i) });
                  focusAt(Math.max(0, i - 1));
                }
              }}
            />
            <button
              type="button"
              className="a-icon-btn"
              aria-label={`Remove choice ${i + 1}${o ? `, ${o}` : ""}`}
              disabled={row.options.length <= 2}
              onClick={() => update({ options: row.options.filter((_, j) => j !== i) })}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="fb-i">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </li>
        ))}
      </ol>
      <div>
        <button
          type="button"
          className="btn bs a-btn a-btn-sm"
          disabled={row.options.length >= 30}
          onClick={() => {
            update({ options: [...row.options, ""] });
            focusAt(row.options.length);
          }}
        >
          Add a choice
        </button>
      </div>
    </div>
  );
}

/** "Show this question: always / only when ..." */
function Condition({ row, earlier, update }: { row: Row; earlier: Row[]; update: (p: Partial<Row>) => void }) {
  const id = useId();
  const sources = earlier.filter((r) => CONDITION_SOURCES.includes(r.type));
  const c = row.config.showIf;
  const setIf = (next?: ShowIf) => update({ config: { ...row.config, showIf: next } });
  const source = c ? sources.find((r) => r.key === c.field) : undefined;
  const missing = c && !source;
  const values = source ? (source.type === "yesno" ? [...YES_NO] : source.options.filter((o) => o.trim())) : [];
  const first = (r: Row): ShowIf =>
    r.type === "consent" ? { field: r.key, op: "answered" } : { field: r.key, op: "is", value: r.type === "yesno" ? "Yes" : r.options.find((o) => o.trim()) };

  return (
    <div className="fb-cond">
      <div className="field">
        <label htmlFor={`${id}-mode`}>Show this question</label>
        <select
          id={`${id}-mode`}
          className="input"
          value={c ? "when" : "always"}
          disabled={!c && !sources.length}
          aria-describedby={!sources.length ? `${id}-none` : undefined}
          onChange={(e) => setIf(e.target.value === "when" && sources[0] ? first(sources[sources.length - 1]) : undefined)}
        >
          <option value="always">Always</option>
          <option value="when">Only when an earlier answer matches</option>
        </select>
        {!c && !sources.length ? (
          <span id={`${id}-none`} className="a-hint">
            To show it only for some applicants, put a choice, yes or no, or checkbox question above it.
          </span>
        ) : null}
      </div>
      {c ? (
        <div className="fb-cond-row">
          <div className="field">
            <label htmlFor={`${id}-src`}>When</label>
            <select
              id={`${id}-src`}
              className="input"
              value={source ? c.field : ""}
              onChange={(e) => {
                const r = sources.find((x) => x.key === e.target.value);
                if (r) setIf(first(r));
              }}
            >
              {missing ? <option value="">Pick a question</option> : null}
              {sources.map((r) => (
                <option key={r.uid} value={r.key}>
                  {r.label || "Untitled question"}
                </option>
              ))}
            </select>
          </div>
          {source ? (
            <div className="field">
              <label htmlFor={`${id}-op`}>Answer</label>
              <select
                id={`${id}-op`}
                className="input"
                value={c.op}
                onChange={(e) => {
                  const op = e.target.value as ShowIf["op"];
                  setIf(op === "is" || op === "is_not" ? { field: c.field, op, value: c.value ?? values[0] } : { field: c.field, op });
                }}
              >
                {source.type === "consent" ? (
                  <>
                    <option value="answered">is ticked</option>
                    <option value="empty">is not ticked</option>
                  </>
                ) : (
                  <>
                    <option value="is">{source.type === "multiselect" ? "includes" : "is"}</option>
                    <option value="is_not">{source.type === "multiselect" ? "doesn't include" : "is not"}</option>
                    <option value="answered">is answered</option>
                    <option value="empty">is left blank</option>
                  </>
                )}
              </select>
            </div>
          ) : null}
          {source && (c.op === "is" || c.op === "is_not") ? (
            <div className="field">
              <label htmlFor={`${id}-val`}>Value</label>
              <select id={`${id}-val`} className="input" value={c.value ?? ""} onChange={(e) => setIf({ ...c, value: e.target.value })}>
                {c.value && !values.includes(c.value) ? <option value={c.value}>{c.value} (no longer a choice)</option> : null}
                {values.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      ) : null}
      {missing ? (
        <p className="a-err" role="alert">
          The question this depends on was moved below it or removed. Pick another, or set it to Always.
        </p>
      ) : null}
    </div>
  );
}

/** Every setting for one question. */
export function FieldSettings({ row, earlier, update, labelRef }: { row: Row; earlier: Row[]; update: (p: Partial<Row>) => void; labelRef?: React.Ref<HTMLInputElement> }) {
  const id = useId();
  const c = row.config;
  const setC = (p: Partial<FieldConfig>) => update({ config: { ...c, ...p } });
  const section = row.type === "section";
  const note = row.type === "note";
  const kind = kindOf(row);
  const multiDropdown = row.type === "multiselect" && choiceLook(row) === "dropdown";

  return (
    <div className="fb-settings">
      <div className="fb-row2">
        {note ? (
          <div className="field fb-span2">
            <label htmlFor={`${id}-help`}>Text</label>
            <textarea
              ref={labelRef as React.Ref<HTMLTextAreaElement>}
              id={`${id}-help`}
              className="input fb-help"
              rows={4}
              value={row.help}
              maxLength={2000}
              placeholder="e.g. Answer in English or Bangla. We read every application."
              aria-invalid={!row.help.trim() ? true : undefined}
              onChange={(e) => update({ help: e.target.value })}
            />
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`${id}-label`}>{section ? "Heading" : "Question"}</label>
            <input
              ref={labelRef}
              id={`${id}-label`}
              className="input"
              value={row.label}
              maxLength={200}
              placeholder={section ? "e.g. About your work" : "e.g. Which city do you live in?"}
              aria-invalid={!row.label.trim() ? true : undefined}
              onChange={(e) => update({ label: e.target.value })}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-type`}>Type</label>
          <select
            id={`${id}-type`}
            className="input"
            value={kind.id}
            onChange={(e) => {
              const next = kindById(e.target.value);
              const fresh = starter(next.id);
              const keepChoices = isChoice(next.type) && row.options.some((o) => o.trim());
              update({
                type: next.type,
                label: next.type === "note" ? row.label || fresh.label : row.type === "note" && row.label === "Text block" ? "" : row.label,
                options: isChoice(next.type) ? (keepChoices ? row.options : fresh.options) : [],
                // Keep what still applies (condition, width); start type settings afresh.
                config: { ...fresh.config, ...(c.showIf ? { showIf: c.showIf } : {}), ...(c.width && CAN_BE_HALF.includes(next.type) ? { width: c.width } : {}) },
                required: takesAnswer(next.type) ? row.required : false,
              });
            }}
          >
            {KIND_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {KINDS.filter((k) => k.group === g).map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {note ? null : (
        <div className="field">
          <label htmlFor={`${id}-help`}>{section ? "Text" : "Help text"}</label>
          <textarea
            id={`${id}-help`}
            className="input fb-help"
            rows={2}
            value={row.help}
            maxLength={section ? 2000 : 600}
            placeholder={section ? "A sentence or two shown under the heading." : "Optional. Shown under the question."}
            onChange={(e) => update({ help: e.target.value })}
          />
        </div>
      )}

      {HAS_PLACEHOLDER.includes(row.type) || multiDropdown ? (
        <div className="field">
          <label htmlFor={`${id}-ph`}>{row.type === "money" ? "Placeholder in the amount box" : "Placeholder"}</label>
          <input
            id={`${id}-ph`}
            className="input"
            value={c.placeholder ?? ""}
            maxLength={120}
            placeholder={row.type === "dropdown" ? "Choose one" : multiDropdown ? "Add an option" : "Optional. Faint text inside the empty box."}
            onChange={(e) => setC({ placeholder: e.target.value || undefined })}
          />
        </div>
      ) : null}

      {isChoice(row.type) ? <Choices row={row} update={update} /> : null}

      {row.type === "multiselect" ? (
        <div className="fb-row2">
          <NumberIn label="Fewest choices" hint="Empty means any number." value={c.minChoices} min={1} max={30} onChange={(v) => setC({ minChoices: v })} />
          <NumberIn label="Most choices allowed" hint="Empty means no limit." value={c.maxChoices} min={1} max={30} onChange={(v) => setC({ maxChoices: v })} />
        </div>
      ) : null}

      {row.type === "number" || row.type === "money" ? (
        <div className="fb-row2">
          <NumberIn label={row.type === "money" ? "Lowest amount" : "Lowest allowed"} value={c.min} min={row.type === "money" ? 0 : undefined} onChange={(v) => setC({ min: v })} />
          <NumberIn label={row.type === "money" ? "Highest amount" : "Highest allowed"} value={c.max} min={row.type === "money" ? 0 : undefined} onChange={(v) => setC({ max: v })} />
        </div>
      ) : null}

      {row.type === "money" ? (
        <>
          <Chips legend="Currencies" all={CURRENCIES} picked={moneyCurrencies(c) as (typeof CURRENCIES)[number][]} label={(v) => v} onChange={(v) => setC({ currencies: v })} />
          <Chips legend="How often" all={MONEY_PERIODS} picked={moneyPeriods(c)} label={(v) => PERIOD_LABELS[v]} onChange={(v) => setC({ periods: v })} />
          <p className="a-hint fb-note">One pick shows as fixed text; several give the applicant a menu.</p>
        </>
      ) : null}

      {row.type === "address" ? (
        <div className="fb-width" role="radiogroup" aria-label="Ask for">
          <span className="a-hint">Ask for</span>
          {(["full", "city"] as const).map((p) => (
            <label key={p} className="fb-seg">
              <input type="radio" name={`${id}-parts`} checked={(c.parts ?? "full") === p} onChange={() => setC({ parts: p === "full" ? undefined : p })} />
              {p === "full" ? "Full address" : "City and country"}
            </label>
          ))}
        </div>
      ) : null}

      {row.type === "date" ? (
        <div className="fb-row2">
          <DateLimit label="Earliest date" value={c.minDate} onChange={(v) => setC({ minDate: v })} />
          <DateLimit label="Latest date" value={c.maxDate} onChange={(v) => setC({ maxDate: v })} />
        </div>
      ) : null}

      {row.type === "text" || row.type === "textarea" ? (
        <div className="fb-row2">
          <NumberIn label="Shortest answer (characters)" hint="Empty means any length." value={c.minLength} min={1} max={row.type === "text" ? 1000 : 10000} onChange={(v) => setC({ minLength: v })} />
          <NumberIn
            label="Longest answer (characters)"
            hint={`Empty means ${row.type === "text" ? "300" : "4,000"}.`}
            value={c.maxLength}
            min={1}
            max={row.type === "text" ? 1000 : 10000}
            onChange={(v) => setC({ maxLength: v })}
          />
        </div>
      ) : null}

      {row.type === "rating" ? (
        <>
          <div className="fb-row2">
            <div className="field">
              <label htmlFor={`${id}-rmin`}>Starts at</label>
              <select id={`${id}-rmin`} className="input" value={ratingRange(c).min} onChange={(e) => setC({ min: Number(e.target.value) })}>
                <option value={0}>0</option>
                <option value={1}>1</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${id}-rmax`}>Ends at</label>
              <select id={`${id}-rmax`} className="input" value={ratingRange(c).max} onChange={(e) => setC({ max: Number(e.target.value) })}>
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="fb-row2">
            <div className="field">
              <label htmlFor={`${id}-lo`}>Word under the low end</label>
              <input id={`${id}-lo`} className="input" value={c.lowLabel ?? ""} maxLength={40} placeholder="e.g. Beginner" onChange={(e) => setC({ lowLabel: e.target.value || undefined })} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-hi`}>Word under the high end</label>
              <input id={`${id}-hi`} className="input" value={c.highLabel ?? ""} maxLength={40} placeholder="e.g. Expert" onChange={(e) => setC({ highLabel: e.target.value || undefined })} />
            </div>
          </div>
        </>
      ) : null}

      {row.type === "file" ? (
        <>
          <fieldset className="fb-types">
            <legend>Accepted files</legend>
            <div className="fb-chips">
              {FILE_GROUP_KEYS.map((g) => {
                const on = fileGroups(c).includes(g);
                return (
                  <label key={g} className="fb-chip">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        const now = fileGroups(c);
                        const next = on ? now.filter((x) => x !== g) : [...now, g];
                        if (next.length) setC({ types: next, accept: undefined });
                      }}
                    />
                    {FILE_GROUPS[g].label.replace(/^./, (x) => x.toUpperCase())}
                    <span className="a-hint">{FILE_GROUPS[g].formats.filter((f) => f !== "jpeg").join(", ")}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="fb-row2">
            <NumberIn label={`How many files (1 to ${MAX_FILES})`} value={c.maxFiles ?? 1} min={1} max={MAX_FILES} onChange={(v) => setC({ maxFiles: v })} />
            <NumberIn label={`Largest file, MB (up to ${MAX_FILE_MB})`} value={c.maxMb ?? MAX_FILE_MB} min={1} max={MAX_FILE_MB} onChange={(v) => setC({ maxMb: v })} />
          </div>
        </>
      ) : null}

      {takesAnswer(row.type) ? (
        <div className="fb-toggles">
          <label className="a-check">
            <input type="checkbox" checked={row.required} onChange={(e) => update({ required: e.target.checked })} />
            <span>{row.type === "consent" ? "Must be ticked" : row.type === "address" ? (c.parts === "city" ? "Required" : "Required (street, city and country)") : "Required"}</span>
          </label>
          {CAN_BE_HALF.includes(row.type) ? (
            <div className="fb-width" role="radiogroup" aria-label="Width">
              <span className="a-hint">Width</span>
              {(["full", "half"] as const).map((w) => (
                <label key={w} className="fb-seg">
                  <input type="radio" name={`${id}-w`} checked={fieldWidth(row) === w} onChange={() => setC({ width: w })} />
                  {w === "full" ? "Full row" : "Half row"}
                </label>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <Condition row={row} earlier={earlier} update={update} />
    </div>
  );
}
