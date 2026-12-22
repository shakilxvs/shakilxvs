import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Divider, EmailLayout, Facts, Highlight, P, Small, TextLink } from "./_components/layout";

export type ShopOrderPlacedProps = {
  name: string;
  orderRef: string;
  items: { name: string; qty: number; total: string }[];
  subtotal: string;
  shipping?: string;
  total: string;
  /** "Cash on Delivery" or "Free". */
  payment: string;
  /** e.g. "Inside Dhaka, 1–2 days". Physical orders only. */
  delivery?: string;
  trackUrl: string;
  /** Free digital orders: files arrive in a separate email right away. */
  downloadsFollow?: boolean;
};

const COD = "Cash on Delivery";

/** Editable words (Email → Templates). Placeholders: {name}, {order}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Order {order} received | shakilxvs shop" },
    preview: { label: "Preview line", default: "Order {order} is in." },
    preview_cod: { label: "Preview line (cash on delivery)", default: "Order {order} is in. Pay in cash when it arrives." },
    heading: { label: "Heading", default: "Thanks, {name}. Your order is in." },
    intro: { label: "First paragraph", default: "We'll confirm it shortly.", multiline: true },
    intro_cod: {
      label: "First paragraph (cash on delivery)",
      default: "We'll confirm it shortly. You pay in cash when it arrives: no card needed.",
      multiline: true,
    },
    intro_downloads: {
      label: "First paragraph (free downloads)",
      default: "Your download link is on its way in a separate email.",
      hint: "Free digital orders, whose files arrive in a separate email.",
      multiline: true,
    },
    label_order: { label: "Label: order", default: "Order" },
    label_subtotal: { label: "Label: subtotal", default: "Subtotal" },
    label_delivery: { label: "Label: delivery charge", default: "Delivery" },
    label_total: { label: "Label: total", default: "Total" },
    label_payment: { label: "Label: payment", default: "Payment" },
    label_ships_to: { label: "Label: ships to", default: "Ships to" },
    button: { label: "Button", default: "Track your order" },
    small: { label: "Small print", default: "Questions about your order? Reply to this email and mention {order}.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you placed an order in the shakilxvs shop." },
  },
  ["name", "order"],
);

/** To the buyer, right after checkout. */
export default function ShopOrderPlaced(props: ShopOrderPlacedProps) {
  const { name, orderRef, items, subtotal, shipping, total, payment, delivery, trackUrl, downloadsFollow } = props;
  const t = copyFor("shop-order-placed", TEXT);
  const v = { name, order: orderRef };
  const cod = payment === COD;
  return (
    <EmailLayout illustration={"order"} preview={t(cod ? "preview_cod" : "preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t(downloadsFollow ? "intro_downloads" : cod ? "intro_cod" : "intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts items={items.map((i) => [`${i.name}${i.qty > 1 ? ` × ${i.qty}` : ""}`, i.total] as const)} />
      <Highlight label={t("label_order")} value={orderRef} />
      <Facts
        items={[
          [t("label_subtotal"), subtotal],
          [t("label_delivery"), shipping],
          [t("label_total"), total],
          [t("label_payment"), payment],
          [t("label_ships_to"), delivery],
        ]}
      />
      <TextLink href={trackUrl}>{t("button", v)}</TextLink>
      <Divider />
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

ShopOrderPlaced.PreviewProps = {
  name: "Ayesha",
  orderRef: "SX-7K2P9QXA",
  items: [
    { name: "Studio Tee (M / Ink)", qty: 1, total: "৳1,200" },
    { name: "Field Notes PDF", qty: 1, total: "৳300" },
  ],
  subtotal: "৳1,500",
  shipping: "৳70",
  total: "৳1,570",
  payment: "Cash on Delivery",
  delivery: "Inside Dhaka, 1–2 days",
  trackUrl: "https://shop.shakilxvs.com/orders/SX-7K2P9QXA?t=preview",
} satisfies ShopOrderPlacedProps;
