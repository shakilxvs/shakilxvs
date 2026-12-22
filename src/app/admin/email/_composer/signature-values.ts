// Plain module (no "use client"): the server page reads EMPTY_SIGNATURE as a value.
// Exported from the client editor it would arrive as a client reference, not the object.

export type LinkRow = { label: string; href: string };
export type SignatureValues = {
  id: string;
  label: string;
  fullName: string;
  title: string;
  company: string;
  imageUrl: string;
  imageShape: "round" | "square";
  phone: string;
  email: string;
  website: string;
  links: LinkRow[];
  socials: LinkRow[];
  isDefault: boolean;
};

export const EMPTY_SIGNATURE: SignatureValues = {
  id: "",
  label: "",
  fullName: "",
  title: "",
  company: "shakilxvs",
  imageUrl: "",
  imageShape: "round",
  phone: "",
  email: "",
  website: "",
  links: [],
  socials: [],
  isDefault: false,
};
