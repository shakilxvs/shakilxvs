import { copyFor, defineCopy } from "./_components/copy";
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

/** Editable words (Email → Templates). Placeholders: {order}, {name}, {total}, {count}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "New order {order}: {total}" },
    preview: { label: "Preview line", default: "{name} ordered {count} items, {total}." },
    preview_one: { label: "Preview line (one item)", default: "{name} ordered {count} item, {total}.", hint: "When the order has one item." },
    heading: { label: "Heading", default: "New order {order}" },
    label_from: { label: "Label: buyer", default: "From" },
    label_phone: { label: "Label: phone", default: "Phone" },
    label_total: { label: "Label: total", default: "Total" },
    label_payment: { label: "Label: payment", default: "Payment" },
    label_area: { label: "Label: area", default: "Area" },
    button: { label: "Button", default: "Open the order" },
  },
  ["order", "name", "total", "count"],
);

/** To each ADMIN_EMAILS address when an order comes in. */
export default function ShopOrderAlert(props: ShopOrderAlertProps) {
  const { orderRef, name, phone, total, payment, items, area, note, adminUrl } = props;
  const t = copyFor("shop-order-alert", TEXT);
  const v = { order: orderRef, name, total, count: items.length };
  return (
    <EmailLayout illustration={"order"} preview={t(items.length === 1 ? "preview_one" : "preview", v)} heading={t("heading", v)}>
      <P>{items.join(", ")}</P>
      <Facts
        items={[
          [t("label_from"), name],
          [t("label_phone"), phone],
          [t("label_total"), total],
          [t("label_payment"), payment],
          [t("label_area"), area],
        ]}
      />
      {note ? <Quote>{note}</Quote> : null}
      <Cta href={adminUrl}>{t("button", v)}</Cta>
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
