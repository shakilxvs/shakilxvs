import { Cta, EmailLayout, Facts, P, Quote, RawLink } from "./_components/layout";

export type ShopOrderAlertProps = {
  orderRef: string;
  name: string;
  phone: string;
  total: string;
  payment: string;
  items: string[];
  area?: string;
  note?: string;
  adminUrl: string;
};

/** To each ADMIN_EMAILS address when an order comes in. */
export default function ShopOrderAlert(props: ShopOrderAlertProps) {
  const { orderRef, name, phone, total, payment, items, area, note, adminUrl } = props;
  return (
    <EmailLayout preview={`${name} ordered ${items.length} ${items.length === 1 ? "item" : "items"}, ${total}.`} heading={`New order ${orderRef}`}>
      <P>{items.join(", ")}</P>
      <Facts
        items={[
          ["From", name],
          ["Phone", phone],
          ["Total", total],
          ["Payment", payment],
          ["Area", area],
        ]}
      />
      {note ? <Quote>{note}</Quote> : null}
      <Cta href={adminUrl}>Open the order</Cta>
      <RawLink href={adminUrl} />
    </EmailLayout>
  );
}

ShopOrderAlert.PreviewProps = {
  orderRef: "SX-7K2P9QXA",
  name: "Ayesha Rahman",
  phone: "01700-000000",
  total: "৳1,570",
  payment: "Cash on Delivery",
  items: ["Studio Tee (M / Ink)", "Field Notes PDF"],
  area: "Inside Dhaka",
  note: "Please call before delivery.",
  adminUrl: "https://shakilxvs.com/admin/shop/orders/00000000-0000-0000-0000-000000000000",
} satisfies ShopOrderAlertProps;
