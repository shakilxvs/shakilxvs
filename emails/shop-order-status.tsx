import { Cta, EmailLayout, Facts, P, RawLink, Small } from "./_components/layout";

export type ShopOrderStatusProps = {
  name: string;
  orderRef: string;
  /** e.g. "Shipped", "Payment received". */
  status: string;
  /** One line for the buyer. */
  line: string;
  trackUrl: string;
};

/** To the buyer when an order moves (confirmed, packed, shipped, delivered, cancelled) or is paid. */
export default function ShopOrderStatus({ name, orderRef, status, line, trackUrl }: ShopOrderStatusProps) {
  return (
    <EmailLayout preview={`${orderRef}: ${line}`} heading={`${status}: order ${orderRef}`} footerNote="You're getting this because you placed an order in the shakilxvs shop.">
      <P>
        Hi {name}, {line.charAt(0).toLowerCase()}
        {line.slice(1)}
      </P>
      <Facts
        items={[
          ["Order", orderRef],
          ["Status", status],
        ]}
      />
      <Cta href={trackUrl}>Track your order</Cta>
      <RawLink href={trackUrl} />
      <Small>Questions? Reply to this email and mention {orderRef}.</Small>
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
