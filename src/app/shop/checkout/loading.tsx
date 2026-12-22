import { CartPageSkeleton } from "../_components/skeletons";

/** Shown while the checkout page loads: the same skeleton the form shows while it checks the cart. */
export default function CheckoutLoading() {
  return <CartPageSkeleton title="shop.checkout.title" lines={1} />;
}
