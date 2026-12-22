"use client";

import Link from "next/link";
import { useSyncExternalStore, type ComponentProps } from "react";
import { isShopHost, stripShopPrefix } from "@/modules/shop/urls";

const noop = () => () => {};

/**
 * A link inside the shop. Hrefs are written with the /shop prefix (it works on every host);
 * on shop.shakilxvs.com the prefix is dropped so addresses stay clean.
 */
export function ShopLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const onShopHost = useSyncExternalStore(noop, () => isShopHost(window.location.hostname), () => false);
  return <Link href={onShopHost ? stripShopPrefix(href) : href} {...rest} />;
}
