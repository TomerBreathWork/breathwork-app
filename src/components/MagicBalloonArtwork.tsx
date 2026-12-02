import { magicBalloonAnchor } from "../magic-balloon";

const sky = new URL("../../prototypes/magic-balloon/layers/01-watercolor-sky.png", import.meta.url).href;
const boy = new URL("../../prototypes/magic-balloon/layers/02-fixed-boy-and-opening.png", import.meta.url).href;
const balloon = new URL("../../prototypes/magic-balloon/layers/03-balloon-coral.png", import.meta.url).href;
const dimension = 1254;

export function MagicBalloonSky() {
  return <img className="magic-balloon-sky" src={sky} alt="" />;
}

export function MagicBalloonLayers({ size }: { size: number }) {
  const [x, y] = magicBalloonAnchor;
  return <svg className="magic-balloon-layers" viewBox={`0 0 ${dimension} ${dimension}`} aria-hidden="true">
    <image data-balloon-size={size} href={balloon} width={dimension} height={dimension}
      transform={`translate(${x} ${y}) scale(${size}) translate(${-x} ${-y})`} />
    <image href={boy} width={dimension} height={dimension} />
  </svg>;
}

export function MagicBalloonStill() {
  return <span className="magic-balloon-still" aria-hidden="true">
    <MagicBalloonSky /><MagicBalloonLayers size={0.73} />
  </span>;
}
