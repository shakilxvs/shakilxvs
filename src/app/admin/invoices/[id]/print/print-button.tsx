"use client";

export function PrintButton() {
  return (
    <button type="button" className="btn bp a-btn" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
