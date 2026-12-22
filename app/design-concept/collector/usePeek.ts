"use client";

import { useState, type PointerEvent } from "react";

// Which volume of a stack the pointer is on, worked out from where the books
// rest: volume 1's face, then the strip each later volume shows to its right.
// The volume in hand comes in front of its neighbours, so asking the browser
// what is under the pointer would only ever find that one; resting positions
// let the pointer run back and forth across the stack without flicker.
export function stackIndexAt(stack: HTMLElement, clientX: number, clientY: number, current: number | null = null): number | null {
  const box = stack.getBoundingClientRect();
  // The homepage is zoomed in CSS, so screen and layout pixels can differ.
  const scale = box.width / stack.offsetWidth || 1;
  const x = (clientX - box.left) / scale;
  const y = (clientY - box.top) / scale;
  const cards = Array.from(stack.children) as HTMLElement[];
  const right = (index: number) => cards[index].offsetLeft + cards[index].offsetWidth;
  const held = current !== null ? cards[current] : undefined;
  if (held && y < held.offsetTop) {
    // On the part that has risen above the stack: keep hold of it.
    const liftedTop = (held.getBoundingClientRect().top - box.top) / scale;
    return y >= liftedTop && x >= held.offsetLeft && x <= right(current!) ? current : null;
  }
  if (!cards.length || x < -6 || x > right(cards.length - 1) + 6 || y < cards[0].offsetTop) return null;
  // A little slack at the edges of the one in hand, so it does not chatter.
  if (held && x <= right(current!) + 3 && x >= (current! > 0 ? right(current! - 1) - 3 : 0)) return current;
  const index = cards.findIndex((_, at) => x <= right(at));
  return index >= 0 ? index : cards.length - 1;
}

/** The volume brought forward, and the pointer handlers that go on the stack. */
export function usePeek() {
  const [peek, setPeek] = useState<number | null>(null);
  return {
    peek, setPeek,
    handlers: {
      onPointerMove(event: PointerEvent<HTMLElement>) {
        if (event.pointerType !== "mouse") return;
        const stack = event.currentTarget;
        const { clientX, clientY } = event;
        setPeek((current) => stackIndexAt(stack, clientX, clientY, current));
      },
      onPointerLeave() { setPeek(null); },
    },
  };
}
