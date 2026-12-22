"use client";

import { Children, type CSSProperties, type ReactNode } from "react";
import { usePeek } from "@/app/design-concept/collector/usePeek";

/** The homepage's series run. It handles like the real gallery's, but the whole cabinet is one link. */
export default function ShowcaseRun({ volumes, children }: { volumes: Array<{ volume: number; missing: boolean }>; children: ReactNode }) {
  const { peek, handlers } = usePeek();
  const books = Children.toArray(children);
  return <div className="rar-inhand-stack" style={{ "--n1": Math.max(volumes.length - 1, 1) } as CSSProperties} {...handlers}>
    {volumes.map(({ volume, missing }, index) => <div className={`rar-inhand-stack-card${missing ? " is-gap" : ""}${peek === index ? " is-peek" : ""}`} key={volume}
      style={{ "--k": index, zIndex: volumes.length - index } as CSSProperties}>
      {books[index]}
      <span className="rar-inhand-stack-num" aria-hidden="true">{volume}</span>
    </div>)}
  </div>;
}
