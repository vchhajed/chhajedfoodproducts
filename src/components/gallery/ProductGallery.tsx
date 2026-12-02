'use client';

import { useState } from 'react';
import AppImage from '@/components/ui/AppImage';
import Lightbox, { type GalleryImage } from './Lightbox';

/** Product page gallery: photo plus printed label, tap either to enlarge. */
export default function ProductGallery({ images }: { images: GalleryImage[] }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const current = images[active] ?? images[0];
  if (!current) return null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Enlarge ${current.caption || current.alt}`}
        className="relative block w-full aspect-square bg-muted rounded-xl cursor-zoom-in"
      >
        <AppImage
          src={current.src}
          alt={current.alt}
          fill
          objectFit="contain"
          sizes="(max-width: 768px) 100vw, 50vw"
        />
        <span className="absolute bottom-2 right-2 rounded-full bg-black/60 text-white text-xs px-3 py-1">
          Tap to enlarge
        </span>
      </button>
      {images.length > 1 && (
        <div className="mt-3 flex gap-3">
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show ${img.caption || img.alt}`}
              className={`relative h-20 w-20 rounded-lg bg-muted border-2 overflow-hidden ${
                i === active ? 'border-primary' : 'border-transparent'
              }`}
            >
              <AppImage src={img.src} alt="" fill objectFit="contain" sizes="80px" />
              <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[10px] text-center">
                {img.caption || 'Image'}
              </span>
            </button>
          ))}
        </div>
      )}
      {open && <Lightbox images={images} startIndex={active} onClose={() => setOpen(false)} />}
    </div>
  );
}
