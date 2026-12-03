'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface GalleryImage {
  src: string;
  alt: string;
  caption?: string;
}

interface LightboxProps {
  images: GalleryImage[];
  startIndex?: number;
  onClose: () => void;
}

/** Full-screen image viewer: swipe or use arrows to move, tap the dark area or press Esc to close. */
export default function Lightbox({ images, startIndex = 0, onClose }: LightboxProps) {
  const [index, setIndex] = useState(Math.min(Math.max(startIndex, 0), images.length - 1));
  const [zoomed, setZoomed] = useState(false);
  const touchX = useRef<number | null>(null);
  const many = images.length > 1;

  const go = useCallback(
    (step: number) => {
      setZoomed(false);
      setIndex((i) => (i + step + images.length) % images.length);
    },
    [images.length]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (many && e.key === 'ArrowRight') go(1);
      if (many && e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [go, many, onClose]);

  const current = images[index];
  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.alt}
      className="fixed inset-0 z-[100] bg-black/90 flex flex-col"
      onClick={onClose}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null || !many || zoomed) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="text-sm">
          {current.caption || current.alt}
          {many ? ` (${index + 1}/${images.length})` : ''}
        </span>
        <button
          type="button"
          aria-label="Close image"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white/15 text-2xl leading-none"
        >
          ×
        </button>
      </div>
      <div className="relative flex-1 min-h-0">
        <div
          className={`h-full w-full p-2 ${zoomed ? 'overflow-auto' : 'flex items-center justify-center'}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.src}
            alt={current.alt}
            onClick={(e) => {
              e.stopPropagation();
              setZoomed((z) => !z);
            }}
            className={`bg-white rounded-lg ${
              zoomed
                ? 'max-w-none h-[70vh] w-auto cursor-zoom-out'
                : 'max-h-full max-w-full object-contain cursor-zoom-in'
            }`}
          />
        </div>
        <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-y-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 text-white text-xs px-3 py-1">
          {zoomed ? 'Scroll to read · tap to zoom out' : 'Tap image to zoom in'}
        </span>
        {many && !zoomed && (
          <>
            <button
              type="button"
              aria-label="Previous image"
              onClick={(e) => {
                e.stopPropagation();
                go(-1);
              }}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 text-2xl"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={(e) => {
                e.stopPropagation();
                go(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/80 text-2xl"
            >
              ›
            </button>
          </>
        )}
      </div>
      {many && (
        <div className="flex justify-center gap-2 pb-4 pt-2" onClick={(e) => e.stopPropagation()}>
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              aria-label={img.caption || img.alt}
              onClick={() => {
                setZoomed(false);
                setIndex(i);
              }}
              className={`h-14 w-14 rounded-md overflow-hidden border-2 bg-white ${
                i === index ? 'border-white' : 'border-transparent opacity-60'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt="" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
