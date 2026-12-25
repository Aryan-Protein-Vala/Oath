"use client";
import { useRef } from "react";
// A local ink lens bends only the letters under the pointer.
export function LiquidText() {
  const lens = useRef<SVGCircleElement>(null);
  return (
    <svg
      viewBox="0 0 1000 285"
      aria-hidden="true"
      className="ink"
      onPointerMove={(e) => {
        const el = e.currentTarget;
        if (
          !lens.current ||
          e.pointerType !== "mouse" ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          return;
        const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
          el.getScreenCTM()?.inverse(),
        );
        lens.current.setAttribute("cx", String(point.x));
        lens.current.setAttribute("cy", String(point.y));
      }}
      onPointerLeave={() => lens.current?.setAttribute("cx", "-200")}
    >
      <defs>
        <radialGradient id="drop">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#808080" />
        </radialGradient>
        <filter id="pull" colorInterpolationFilters="sRGB">
          <feImage
            href="#field"
            result="map"
            x="0"
            y="0"
            width="1000"
            height="285"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="map"
            scale="44"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <g id="field">
          <rect width="1000" height="285" fill="#808080" />
          <circle ref={lens} cx="-200" cy="0" r="115" fill="url(#drop)" />
        </g>
      </defs>
      <text
        x="0"
        y="257"
        fontSize="350"
        textLength="990"
        lengthAdjust="spacingAndGlyphs"
        fill="white"
        filter="url(#pull)"
      >
        OATH
      </text>
    </svg>
  );
}
