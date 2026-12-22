import { HERO_ART, type HeroArtKind } from "@/components/tech/hero-art-kinds";
import { stackField, type StackValue } from "@/modules/tech/fields";
import type { Field } from "../fields";

/** The drawing beside a page hero's headline (contact, careers, services). */
export type HeroArtProps = { art: HeroArtKind; artStack: StackValue };

type Option = { value: string; label: string };

/** "Drawing" and "Logos in the drawing" fields. `extra` options go before "No drawing". */
export function heroArtFields(extra: readonly Option[] = []): Field[] {
  const none = HERO_ART.filter((o) => o.value === "none");
  const kinds = HERO_ART.filter((o) => o.value !== "none");
  return [
    {
      key: "art",
      label: "Drawing",
      kind: "select",
      options: [...kinds, ...extra, ...none],
      hint: "The drawing beside the headline. Pick “No drawing” to hide it.",
    },
    stackField("artStack", "Logos in the drawing", {
      max: 5,
      hint: "Shown on the drawing's tiles, in order. The payment drawing shows none.",
    }),
  ];
}
