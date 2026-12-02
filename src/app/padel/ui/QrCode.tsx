"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/* A QR code for a link, drawn as SVG so it stays sharp from a phone to a TV.
   Navy on the pale tile, the logo's colours, with the quiet zone a camera
   needs around it. Medium error correction: it still scans on a glossy TV. */

export function QrCode({ value, label, className = "" }: { value: string; label: string; className?: string }) {
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let live = true;
    QRCode.toString(value, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 2,
      color: { dark: "#0b1823", light: "#f3f8e2" },
    })
      .then((s) => live && setSvg(s))
      .catch(() => live && setSvg(""));
    return () => {
      live = false;
    };
  }, [value]);

  return (
    <div
      role="img"
      aria-label={label}
      className={`aspect-square overflow-hidden rounded-xl bg-[#f3f8e2] [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      // Markup made by the qrcode library from our own URL, not user content.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
