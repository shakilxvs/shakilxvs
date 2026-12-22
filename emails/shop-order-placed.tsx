import { Cta, Divider, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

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

/** To the buyer, right after checkout. */
export default function ShopOrderPlaced(props: ShopOrderPlacedProps) {
  const { name, orderRef, items, subtotal, shipping, total, payment, delivery, trackUrl, downloadsFollow } = props;
  return (
    <EmailLayout
      preview={`Order ${orderRef} is in. ${payment === "Cash on Delivery" ? "Pay in cash when it arrives." : ""}`.trim()}
      heading={`Thanks, ${name}. Your order is in.`}
      footerNote="You're getting this because you placed an order in the shakilxvs shop."
    >
      <P>
        {downloadsFollow
          ? "Your download link is on its way in a separate email."
          : payment === "Cash on Delivery"
            ? "We'll confirm it shortly. You pay in cash when it arrives: no card needed."
            : "We'll confirm it shortly."}
      </P>
      <Facts items={items.map((i) => [`${i.name}${i.qty > 1 ? ` × ${i.qty}` : ""}`, i.total] as const)} />
      <Facts
        items={[
          ["Order", orderRef],
          ["Subtotal", subtotal],
          ["Delivery", shipping],
          ["Total", total],
          ["Payment", payment],
          ["Ships to", delivery],
        ]}
      />
      <Cta href={trackUrl}>Track your order</Cta>
      <RawLink href={trackUrl} />
      <Divider />
      <Small>Questions about your order? Reply to this email and mention {orderRef}.</Small>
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
