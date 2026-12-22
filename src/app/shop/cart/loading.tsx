import { CartPageSkeleton } from "../_components/skeletons";

/** Shown while the cart page loads: the same skeleton the cart shows while it reads the saved cart. */
export default function CartLoading() {
  return <CartPageSkeleton title="shop.cart.title" lines={2} />;
}
