import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { EmailLayout, Facts, P, Small, TextLink } from "./_components/layout";

export type ShopOrderStatusProps = {
  name: string;
  orderRef: string;
  /** e.g. "Shipped", "Payment received". */
  status: string;
  /** One line for the buyer. */
  line: string;
  trackUrl: string;
};

/** Editable words (Email → Templates). Placeholders: {name}, {order}, {status}, {line}, {line_lower}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "{status}: order {order} | shakilxvs shop", hint: "{status} is the new status, e.g. Shipped." },
    preview: { label: "Preview line", default: "{order}: {line}", hint: "{line} is the one-line update for this status." },
    heading: { label: "Heading", default: "{status}: order {order}" },
    intro: { label: "First paragraph", default: "Hi {name}, {line_lower}", hint: "{line_lower} is the update starting in lower case.", multiline: true },
    label_order: { label: "Label: order", default: "Order" },
    label_status: { label: "Label: status", default: "Status" },
    button: { label: "Button", default: "Track your order" },
    small: { label: "Small print", default: "Questions? Reply to this email and mention {order}.", multiline: true },
    footer_note: { label: "Why they got it", default: "You're getting this because you placed an order in the shakilxvs shop." },
  },
  ["name", "order", "status", "line", "line_lower"],
);

/** To the buyer when an order moves (confirmed, packed, shipped, delivered, cancelled) or is paid. */
export default function ShopOrderStatus({ name, orderRef, status, line, trackUrl }: ShopOrderStatusProps) {
  const t = copyFor("shop-order-status", TEXT);
  const v = { name, order: orderRef, status, line, line_lower: line.charAt(0).toLowerCase() + line.slice(1) };
  return (
    <EmailLayout illustration={/ship|dispatch|on its way/i.test(status) ? "shipped" : undefined} preview={t("preview", v)} heading={t("heading", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      <Facts
        items={[
          [t("label_order"), orderRef],
          [t("label_status"), status],
        ]}
      />
      <TextLink href={trackUrl}>{t("button", v)}</TextLink>
      {paragraphs(t("small", v)).map((p, i) => (
        <Small key={i}>{p}</Small>
      ))}
    </EmailLayout>
  );
}

ShopOrderStatus.PreviewProps = {
  name: "Ayesha",
  orderRef: "SX-7K2P9QXA",
  status: "Shipped",
  line: "Your order is on its way.",
  trackUrl: "https://shop.shakilxvs.com/orders/SX-7K2P9QXA?t=preview",
} satisfies ShopOrderStatusProps;
