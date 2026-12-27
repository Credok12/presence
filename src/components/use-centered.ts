import { useEffect, useRef } from "react";

/** Menu qui défile de côté : amène l'élément choisi au milieu. */
export function useCentered(current: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const on = ref.current?.querySelector("[aria-current]")?.getBoundingClientRect();
    if (!ref.current || !on) return;
    const nav = ref.current.getBoundingClientRect();
    ref.current.scrollLeft += on.left - nav.left - (nav.width - on.width) / 2;
  }, [current]);
  return ref;
}
