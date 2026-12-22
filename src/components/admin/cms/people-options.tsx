"use client";

import { createContext, useContext } from "react";

export type PersonOption = { value: string; label: string };

const PeopleOptions = createContext<readonly PersonOption[]>([]);

/** The team members a "person" field can pick (the site editor passes the Team page's people). */
export function PeopleOptionsProvider({ value, children }: { value: readonly PersonOption[]; children: React.ReactNode }) {
  return <PeopleOptions.Provider value={value}>{children}</PeopleOptions.Provider>;
}

export const usePeopleOptions = () => useContext(PeopleOptions);
