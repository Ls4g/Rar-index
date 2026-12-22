"use client";

import { useState } from "react";

export default function CollectorShareButton({ username }: { username: string }) {
  const [message, setMessage] = useState("");
  async function share() {
    const url = `${window.location.origin}/collectors/${encodeURIComponent(username)}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied");
      // Have the preview picture ready before the link is pasted into a chat.
      const picture = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content;
      if (picture) new Image().src = picture;
    } catch { setMessage("Could not copy this link"); }
  }
  return <span className="collector-share-wrap"><button type="button" className="collector-share-button" onClick={() => void share()}>Copy gallery link ↗</button><span role="status">{message}</span></span>;
}
