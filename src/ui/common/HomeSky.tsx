import horizon from '../../assets/home-horizon.webp';

/** Scenic illustration; the arrival photograph uses the measured site and time. */
export function HomeSky() {
  return <figure className="homecoming-scene">
    <img className="homecoming-sky" src={horizon} width={2172} height={724}
      alt="Earth horizon illustration: sunlit ocean and detailed clouds beneath a thin blue atmosphere." />
    <figcaption className="faint">Earth’s horizon · illustration</figcaption>
  </figure>;
}
