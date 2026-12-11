import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const KEY = 'rk_cart';

function readCart() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

// Holds only what the visitor picked; prices are re-checked by the server at review and submit.
export function CartProvider({ children }) {
  const [items, setItems] = useState(readCart);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(items)), [items]);

  const value = useMemo(() => ({
    items,
    count: items.reduce((n, i) => n + i.quantity, 0),
    add(item, quantity = 1, note = '') {
      setItems((list) => {
        const found = list.find((i) => i.id === item.id);
        if (found) return list.map((i) => (i.id === item.id ? { ...i, quantity: Math.min(999, i.quantity + quantity), note: note || i.note } : i));
        return [...list, { id: item.id, name: item.name, itemType: item.item_type, price: item.price, imageKey: item.image_key, altText: item.alt_text, quantity, note }];
      });
    },
    update(id, patch) {
      setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    },
    remove(id) {
      setItems((list) => list.filter((i) => i.id !== id));
    },
    clear() {
      setItems([]);
    },
  }), [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export const useCart = () => useContext(CartContext);
