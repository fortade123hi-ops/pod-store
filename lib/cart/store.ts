import { useSyncExternalStore } from "react";
import type { CartItem } from "@/lib/cart/types";

/**
 * Tiny localStorage-backed cart store exposed through `useSyncExternalStore`.
 *
 * - The server snapshot is always an empty cart, so pages prerender cleanly
 *   and hydration never mismatches; real items appear right after hydration.
 * - Updates from other tabs arrive through the `storage` event.
 * - Storage failures (private mode, quota) degrade to an in-memory cart.
 */

const STORAGE_KEY = "stylek:cart:v1";
const EMPTY: CartItem[] = [];

let snapshot: CartItem[] = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clampQuantity(quantity: number, maxQuantity: number): number {
  const upper = Math.max(1, Math.floor(maxQuantity));
  return Math.max(1, Math.min(Math.floor(quantity), upper));
}

/** Defensive validation of data read from localStorage (it can be edited by hand). */
function sanitizeItem(value: unknown): CartItem | null {
  if (!isRecord(value)) return null;
  if (typeof value.key !== "string" || !value.key) return null;
  if (value.kind !== "ready_made" && value.kind !== "custom") return null;
  if (typeof value.quantity !== "number" || !Number.isFinite(value.quantity)) {
    return null;
  }
  if (value.quantity < 1) return null;
  if (
    typeof value.unitPriceCents !== "number" ||
    !Number.isFinite(value.unitPriceCents) ||
    value.unitPriceCents < 0
  ) {
    return null;
  }
  if (typeof value.variantId !== "string" || typeof value.title !== "string") {
    return null;
  }

  const rawMax = value.maxQuantity;
  const maxQuantity =
    typeof rawMax === "number" && Number.isFinite(rawMax) && rawMax >= 1
      ? Math.floor(rawMax)
      : Math.floor(value.quantity);

  return {
    ...(value as unknown as CartItem),
    quantity: clampQuantity(value.quantity, maxQuantity),
    maxQuantity,
  };
}

function readFromStorage(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY;
    const items: CartItem[] = [];
    for (const entry of parsed) {
      const item = sanitizeItem(entry);
      if (item) items.push(item);
    }
    return items.length > 0 ? items : EMPTY;
  } catch {
    return EMPTY;
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function commit(next: CartItem[]) {
  snapshot = next.length > 0 ? next : EMPTY;
  hydrated = true;
  try {
    if (snapshot.length > 0) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage unavailable — keep the in-memory cart for this session.
  }
  emit();
}

function getSnapshot(): CartItem[] {
  if (!hydrated && typeof window !== "undefined") {
    snapshot = readFromStorage();
    hydrated = true;
  }
  return snapshot;
}

function getServerSnapshot(): CartItem[] {
  return EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    snapshot = readFromStorage();
    hydrated = true;
    emit();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Add an item, merging with an existing line that has the same `key`. */
export function addCartItem(item: CartItem): void {
  const current = getSnapshot();
  const existing = current.find((candidate) => candidate.key === item.key);

  if (existing) {
    const merged = {
      ...item,
      quantity: clampQuantity(existing.quantity + item.quantity, item.maxQuantity),
    } as CartItem;
    commit(
      current.map((candidate) =>
        candidate.key === item.key ? merged : candidate,
      ),
    );
    return;
  }

  commit([
    ...current,
    {
      ...item,
      quantity: clampQuantity(item.quantity, item.maxQuantity),
    } as CartItem,
  ]);
}

export function updateCartItemQuantity(key: string, quantity: number): void {
  const current = getSnapshot();
  commit(
    current.map((item) =>
      item.key === key
        ? ({ ...item, quantity: clampQuantity(quantity, item.maxQuantity) } as CartItem)
        : item,
    ),
  );
}

export function removeCartItem(key: string): void {
  commit(getSnapshot().filter((item) => item.key !== key));
}

export function clearCart(): void {
  commit([]);
}

/** Subscribe to the cart lines (empty array during SSR / hydration). */
export function useCartItems(): CartItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Total number of pieces in the cart (sum of quantities). */
export function useCartCount(): number {
  const items = useCartItems();
  return items.reduce((total, item) => total + item.quantity, 0);
}
