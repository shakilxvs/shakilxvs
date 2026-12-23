import { Link } from "@react-email/components";
import { brand } from "./_components/brand";
import { copyFor, defineCopy, paragraphs } from "./_components/copy";
import { Cta, EmailLayout, P, Small } from "./_components/layout";

export type ShopDownloadReadyProps = {
  name: string;
  orderRef: string;
  files: { name: string; url: string }[];
  /** e.g. "7 days". */
  expiresIn: string;
  trackUrl: string;
};

const MANY = "When the order has more than one file.";

/** Editable words (Email → Templates). Placeholders: {name}, {order}, {expires}, {file}, {count}. */
export const TEXT = defineCopy(
  {
    subject: { label: "Subject", default: "Your download for {order} | shakilxvs shop" },
    preview: { label: "Preview line", default: "Your download is ready. Links work for {expires}." },
    preview_many: { label: "Preview line (several files)", default: "Your downloads are ready. Links work for {expires}.", hint: MANY },
    heading: { label: "Heading", default: "Your download is ready" },
    heading_many: { label: "Heading (several files)", default: "Your downloads are ready", hint: MANY },
    intro: {
      label: "First paragraph",
      default:
        "Hi {name}, thanks for your order {order}. The links below work for {expires}. Need a fresh one later? Open your order and we'll send it again.",
      multiline: true,
    },
    button: { label: "Button", default: "Download {file}", hint: "{file} is the first file's name." },
    file_count: { label: "Number of files", default: "{count} files in this order.", hint: "Shown when the order has more than one file." },
    order_link: { label: "Before the order link", default: "Your order:" },
    footer_note: { label: "Why they got it", default: "You're getting this because you ordered a digital product in the shakilxvs shop." },
  },
  ["name", "order", "expires", "file", "count"],
);

/** To the buyer when digital items unlock (free right away; paid once the payment is confirmed). */
export default function ShopDownloadReady({ name, orderRef, files, expiresIn, trackUrl }: ShopDownloadReadyProps) {
  const [first, ...rest] = files;
  const t = copyFor("shop-download-ready", TEXT);
  const v = { name, order: orderRef, expires: expiresIn, file: first?.name ?? "", count: files.length };
  const one = files.length === 1;
  return (
    <EmailLayout illustration={"download"} preview={t(one ? "preview" : "preview_many", v)} heading={t(one ? "heading" : "heading_many", v)} footerNote={t("footer_note", v)}>
      {paragraphs(t("intro", v)).map((p, i) => (
        <P key={i}>{p}</P>
      ))}
      {first ? <Cta href={first.url}>{t("button", v)}</Cta> : null}
      {files.map((f) => (
        <Small key={f.url}>
          {f.name}:{" "}
          <Link href={f.url} style={{ color: brand.violet, wordBreak: "break-all" }}>
            {f.url}
          </Link>
        </Small>
      ))}
      {rest.length ? paragraphs(t("file_count", v)).map((p, i) => <Small key={i}>{p}</Small>) : null}
      <Small>
        {t("order_link", v)}{" "}
        <Link href={trackUrl} style={{ color: brand.violet, wordBreak: "break-all" }}>
          {trackUrl}
        </Link>
      </Small>
    </EmailLayout>
  );
}

ShopDownloadReady.PreviewProps = {
  name: "Ayesha",
  orderRef: "SX-7K2P9QXA",
  files: [{ name: "Field Notes.pdf", url: "https://shakilxvs.com/api/shop/download/preview-token" }],
  expiresIn: "7 days",
  trackUrl: "https://shop.shakilxvs.com/orders/SX-7K2P9QXA?t=preview",
} satisfies ShopDownloadReadyProps;
