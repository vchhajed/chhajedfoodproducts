'use client';

import { useMemo, useRef, useState } from 'react';
import geography from '@/data/coverage-geography.json';
import type { PartyRecord } from '@/lib/parties';

type Coordinates = number[] | Coordinates[];
type Feature = {
  geometry: { type: string; coordinates: Coordinates };
  properties: { name?: string };
};
type Collection = { features: Feature[] };
const geo = geography as unknown as {
  states: Collection;
  maharashtraDistricts: Collection;
  wards: Collection;
};
const project = ([lon, lat]: number[]) => [
  (lon * Math.PI) / 180,
  -Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)),
];
function positions(coordinates: Coordinates): number[][] {
  return typeof coordinates[0] === 'number'
    ? [coordinates as number[]]
    : (coordinates as Coordinates[]).flatMap(positions);
}
function rings(feature: Feature): number[][][] {
  const c = feature.geometry.coordinates;
  if (feature.geometry.type === 'Polygon') return c as number[][][];
  if (feature.geometry.type === 'MultiPolygon') return (c as number[][][][]).flat();
  return [];
}

export default function CoverageMap({ parties }: { parties: PartyRecord[] }) {
  const [region, setRegion] = useState('india');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState([0, 0]);
  const [selected, setSelected] = useState('');
  const drag = useRef<{ x: number; y: number; pan: number[] } | null>(null);
  const target =
    region === 'pune'
      ? geo.wards.features
      : region === 'maharashtra'
        ? geo.states.features.filter((f) => f.properties.name === 'Maharashtra')
        : geo.states.features;
  const bounds = target.flatMap((f) => positions(f.geometry.coordinates)).map(project);
  const xs = bounds.map((p) => p[0]),
    ys = bounds.map((p) => p[1]);
  const minX = Math.min(...xs),
    minY = Math.min(...ys),
    dx = Math.max(...xs) - minX,
    dy = Math.max(...ys) - minY;
  const scale = Math.min(760 / dx, 460 / dy);
  const xy = (p: number[]) => {
    const [x, y] = project(p);
    return [
      20 + (760 - dx * scale) / 2 + (x - minX) * scale,
      20 + (460 - dy * scale) / 2 + (y - minY) * scale,
    ];
  };
  const path = (f: Feature) =>
    rings(f)
      .map(
        (ring) =>
          ring
            .map(
              (p, i) =>
                `${i ? 'L' : 'M'}${xy(p)
                  .map((n) => n.toFixed(2))
                  .join(',')}`
            )
            .join('') + 'Z'
      )
      .join('');
  const points = useMemo(() => {
    const map = new Map<
      string,
      { key: string; lon: number; lat: number; name: string; parties: PartyRecord[] }
    >();
    for (const p of parties) {
      if (p.latitude === null || p.longitude === null) continue;
      const key = `${p.latitude},${p.longitude}`;
      if (!map.has(key))
        map.set(key, {
          key,
          lon: p.longitude,
          lat: p.latitude,
          name: p.area || p.state || 'Imported location',
          parties: [],
        });
      map.get(key)!.parties.push(p);
    }
    return Array.from(map.values());
  }, [parties]);
  const active = points.find((p) => p.key === selected);
  function reset() {
    setPan([0, 0]);
    setZoom(1);
  }
  const visibleFeatures = region === 'pune' ? geo.wards.features : geo.states.features;
  const button = 'px-3 py-2 rounded-lg border border-border bg-background disabled:opacity-50';
  return (
    <section className="space-y-3">
      <h2 className="font-headline text-xl">Geographic coverage</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Region
          <select
            className={`${button} block`}
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              reset();
            }}
          >
            <option value="india">India</option>
            <option value="maharashtra">Maharashtra</option>
            <option value="pune">Pune & PCMC</option>
          </select>
        </label>
        <button
          className={button}
          disabled={zoom >= 24}
          onClick={() => setZoom(Math.min(24, zoom * 1.6))}
        >
          Zoom +
        </button>
        <button
          className={button}
          disabled={zoom <= 1}
          onClick={() => setZoom(Math.max(1, zoom / 1.6))}
        >
          Zoom −
        </button>
        <button className={button} onClick={reset}>
          Fit region
        </button>
        <span>{zoom.toFixed(1)}× · drag to pan</span>
      </div>
      <svg
        viewBox="0 0 800 500"
        className="w-full bg-muted/30 rounded-lg touch-none"
        role="img"
        aria-label="Parties at imported coordinates. Larger bubbles represent more parties."
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, pan };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setPan([
            drag.current.pan[0] + ((e.clientX - drag.current.x) * 800) / rect.width,
            drag.current.pan[1] + ((e.clientY - drag.current.y) * 500) / rect.height,
          ]);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <title>Party coverage using imported area or city coordinates</title>
        <defs>
          <clipPath id="admin-coverage-clip">
            <rect width="800" height="500" />
          </clipPath>
        </defs>
        <g clipPath="url(#admin-coverage-clip)">
          <g
            transform={`translate(${400 + pan[0]},${250 + pan[1]}) scale(${zoom}) translate(-400,-250)`}
          >
            {visibleFeatures.map((f, i) => (
              <path
                key={i}
                d={path(f)}
                fill="var(--color-card)"
              fillRule="evenodd"
                stroke="var(--color-border)"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {region === 'maharashtra' &&
              geo.maharashtraDistricts.features.map((f, i) => (
                <path
                  key={`d-${i}`}
                  d={path(f)}
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="0.5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            {points.map((p) => {
              const [cx, cy] = xy([p.lon, p.lat]);
              return (
                <circle
                  key={p.key}
                  cx={cx}
                  cy={cy}
                  r={Math.min(24, 4 + Math.sqrt(p.parties.length) * 3) / zoom}
                  fill="var(--color-primary)"
                  opacity={active && active.key !== p.key ? 0.35 : 0.8}
                  onClick={() => setSelected(p.key)}
                >
                  <title>
                    {p.name}: {p.parties.length} parties
                  </title>
                </circle>
              );
            })}
          </g>
        </g>
      </svg>
      <label className="block">
        Map location
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className={`${button} block max-w-full`}
        >
          <option value="">Choose a location</option>
          {points.map((p) => (
            <option value={p.key} key={p.key}>
              {p.name} — {p.parties.length} parties
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm" aria-live="polite">
        {active
          ? `${active.name}: ${active.parties.map((p) => p.name).join(', ')}`
          : `${parties.filter((p) => p.latitude !== null).length} of ${parties.length} filtered parties have imported coordinates. No location is guessed from the sales group.`}
      </p>
      <p className="text-xs text-muted-foreground">
        Bubble size = parties, not sales. Coordinate precision depends on the import; area centres
        do not identify exact shops. Historical boundaries:{' '}
        <a href="https://www.geoboundaries.org/" className="underline">
          geoBoundaries
        </a>{' '}
        /{' '}
        <a href="https://projects.datameet.org/Municipal_Spatial_Data/" className="underline">
          DataMeet
        </a>{' '}
        (CC BY 2.5 India).
      </p>
    </section>
  );
}
