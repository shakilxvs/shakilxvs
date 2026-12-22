import { CLOUD_BASE } from "@/lib/cloudinary-cloud";
import { getPublicPortfolio } from "@/modules/portfolio/queries";
import { portfolioPublicUrl } from "@/modules/portfolio/urls";
import { buildVcard } from "@/modules/portfolio/vcard";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function GET(_req: Request, { params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const p = await getPublicPortfolio(username);
  if (!p || !p.data.vcard) return new Response("Not found", { status: 404 });
  const photo = p.data.avatar ? `${CLOUD_BASE}/c_fill,g_face,w_400,h_400,f_jpg,q_auto/${p.data.avatar.path}` : null;
  return new Response(buildVcard(p.data, portfolioPublicUrl(p.username), photo), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${p.username}.vcf"`,
    },
  });
}
