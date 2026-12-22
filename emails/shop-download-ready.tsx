import { Link } from "@react-email/components";
import { brand } from "./_components/brand";
import { Cta, EmailLayout, P, Small } from "./_components/layout";

export type ShopDownloadReadyProps = {
  name: string;
  orderRef: string;
  files: { name: string; url: string }[];
  /** e.g. "7 days". */
  expiresIn: string;
  trackUrl: string;
};

/** To the buyer when digital items unlock (free right away; paid once the payment is confirmed). */
export default function ShopDownloadReady({ name, orderRef, files, expiresIn, trackUrl }: ShopDownloadReadyProps) {
  const [first, ...rest] = files;
  return (
    <EmailLayout
      preview={`Your ${files.length === 1 ? "download is" : "downloads are"} ready. Links work for ${expiresIn}.`}
      heading={`Your ${files.length === 1 ? "download is" : "downloads are"} ready`}
      footerNote="You're getting this because you ordered a digital product in the shakilxvs shop."
    >
      <P>Hi {name}, thanks for your order {orderRef}. The links below work for {expiresIn}. Need a fresh one later? Open your order and we&apos;ll send it again.</P>
      {first ? <Cta href={first.url}>{`Download ${first.name}`}</Cta> : null}
      {files.map((f) => (
        <Small key={f.url}>
          {f.name}:{" "}
          <Link href={f.url} style={{ color: brand.violet, wordBreak: "break-all" }}>
            {f.url}
          </Link>
        </Small>
      ))}
      {rest.length ? <Small>{rest.length + 1} files in this order.</Small> : null}
      <Small>
        Your order:{" "}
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
