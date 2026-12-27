import { useMemo } from "react";
import { ART, ART_STYLE, ART_VIEW_BOX } from "./artFrame";
import { ribbonStripes, type Side } from "./ribbonStripes";

interface Props {
  side: Side;
  reach: number;
}

const MARGIN = 100;
const PAPER_SPECKS =
  "M0.3 62.4l1.3 1M61.0 56.0l0.7 1M24.9 53.2l1.6 1M76.7 26.0l1.7 1M13.1 81.1l0.1 1M27.1 23.9l0.6 1M22.7 72.8l1.9 1M89.9 76.4l0.0 1M62.8 9.6l1.3 1M75.5 26.6l0.4 1M31.3 45.7l0.2 1M41.1 22.6l0.9 1M60.1 1.2l0.3 1M41.5 42.6l1.0 1M42.0 62.7l1.6 1M29.5 21.1l0.6 1M48.4 8.4l0.7 1M81.2 43.3l1.0 1M75.9 68.8l1.4 1M80.1 78.2l0.2 1M81.5 40.4l1.0 1M45.3 21.8l1.8 1M63.7 9.5l1.0 1M70.7 72.4l1.1 1M38.0 77.0l0.6 1M15.9 50.6l1.2 1M19.1 86.2l1.6 1M2.9 75.5l1.4 1M19.3 30.0l0.6 1M58.7 69.0l1.9 1M45.6 2.2l0.6 1M19.9 69.3l1.2 1M54.6 62.2l0.2 1M3.2 52.0l1.3 1M71.0 77.3l0.5 1M34.5 75.3l0.5 1M31.3 76.0l1.5 1M46.3 2.3l1.8 1M27.9 82.7l1.7 1M62.6 3.6l0.4 1M19.5 31.3l0.6 1M50.4 52.5l1.9 1M21.0 36.1l1.9 1M77.4 26.4l0.1 1M71.5 59.4l0.6 1M9.9 35.0l1.2 1M7.0 39.9l0.7 1M70.3 62.9l1.7 1M72.4 16.1l0.2 1M42.4 60.0l1.1 1M89.7 20.9l0.6 1M8.6 53.7l0.4 1M55.2 62.1l1.8 1M11.2 73.8l0.7 1M71.5 54.1l0.5 1M55.9 73.8l0.4 1M33.0 76.0l1.1 1M64.3 65.4l1.8 1M56.6 41.5l0.1 1M20.9 48.5l0.5 1M58.0 84.7l1.3 1M49.6 77.4l1.5 1M81.4 67.1l1.6 1M2.8 10.3l0.1 1M69.3 33.2l1.5 1M20.5 3.5l1.4 1M31.6 40.0l1.9 1M58.6 41.4l0.7 1M80.8 62.6l1.3 1M64.9 52.2l0.9 1M50.8 72.0l1.3 1M46.9 58.7l0.9 1M9.9 46.5l1.4 1M20.6 79.1l0.5 1M62.3 8.9l1.0 1M66.1 69.3l1.9 1M0.7 6.2l0.4 1M53.8 39.8l2.0 1M9.0 37.4l1.8 1M21.2 7.3l1.6 1M83.5 47.0l1.0 1M60.0 34.5l0.3 1M55.7 18.3l1.5 1M58.2 23.1l0.8 1M28.3 43.3l1.1 1M3.5 14.0l0.6 1M42.1 44.7l1.1 1M15.6 67.5l0.5 1M25.7 31.1l0.3 1M3.5 84.3l1.2 1M34.3 35.3l0.1 1M2.8 29.2l0.8 1M74.6 76.1l0.2 1M54.8 54.0l1.8 1M60.8 69.7l0.4 1M27.2 73.1l1.2 1M3.2 21.2l0.0 1M88.4 72.1l1.7 1M61.3 72.5l1.1 1M50.7 88.1l1.1 1M7.3 46.6l1.1 1M0.7 29.3l1.7 1M75.6 35.4l1.3 1M55.4 60.1l1.5 1M66.2 38.1l0.2 1M89.0 58.7l1.4 1M15.8 68.2l1.0 1M89.7 45.7l0.4 1M29.5 72.4l1.9 1M43.1 26.5l1.4 1M50.5 51.1l0.8 1M53.9 10.0l0.3 1M33.8 65.8l0.7 1M39.6 48.5l0.9 1M45.6 2.7l1.3 1M17.0 50.4l0.4 1M53.3 40.2l1.8 1M4.0 17.1l0.1 1M16.4 73.8l1.6 1M16.7 42.9l0.7 1";

export const RibbonEnd = ({ side, reach }: Props) => {
  const { red, white } = useMemo(
    () => ribbonStripes(side, reach),
    [side, reach],
  );
  const specks = `newyear-specks-${side}`;
  const paper = `newyear-paper-${side}`;
  const sheet = {
    x: -reach - MARGIN,
    y: 0,
    width: ART.width + (reach + MARGIN) * 2,
    height: ART.height + MARGIN,
  };

  return (
    <svg
      aria-hidden="true"
      viewBox={ART_VIEW_BOX}
      style={ART_STYLE}
      className="absolute overflow-visible"
    >
      <pattern id={specks} width="90" height="90" patternUnits="userSpaceOnUse">
        <rect width="90" height="90" fill="white" />
        <path d={PAPER_SPECKS} stroke="#555" strokeWidth="1.2" />
      </pattern>
      <mask id={paper} maskUnits="userSpaceOnUse" {...sheet}>
        <rect {...sheet} fill={`url(#${specks})`} />
      </mask>
      <g mask={`url(#${paper})`}>
        <path d={red} fill="#e43b27" />
        <path d={white} fill="white" />
      </g>
    </svg>
  );
};
