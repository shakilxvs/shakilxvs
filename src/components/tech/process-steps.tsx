import { ProcessStation } from "./glyphs";
import type { StationKind } from "./station-kinds";

export type ProcessDrawing = { kind: StationKind; stack: string[] };

/**
 * The process as a row of plates: each step's drawing, its number, title and line. A step
 * without a drawing shows text only. Used on home, services and every practice page.
 */
export function ProcessSteps({ steps, drawings }: { steps: { title: string; text: string }[]; drawings: ProcessDrawing[] }) {
  return (
    <ol className="sq">
      {steps.map((step, i) => {
        const d = drawings[i];
        return (
          <li key={step.title} className="rv">
            {d ? <ProcessStation kind={d.kind} stack={d.stack} className="sqd" /> : null}
            <h3 className="h3 sqt">
              <span className="sn" aria-hidden="true">
                {i + 1}
              </span>
              {step.title}
            </h3>
            <p className="sqp">{step.text}</p>
          </li>
        );
      })}
    </ol>
  );
}
