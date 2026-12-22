"use client";

import { useEffect } from "react";
import { clearCart } from "../../_components/cart-store";

/** Empties the browser cart once the order it held has been placed. */
export function ClearCart() {
  useEffect(() => clearCart(), []);
  return null;
}
