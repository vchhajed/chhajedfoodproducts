'use client';

import { useState } from 'react';
import AppImage from '@/components/ui/AppImage';
import Icon from '@/components/ui/AppIcon';
import { useCart } from '@/context/CartContext';
import { Product } from '@/data/products';
import Link from 'next/link';
import { familyPath, productPath } from '@/lib/productSeo';
import Lightbox from '@/components/gallery/Lightbox';

interface ProductCardProps {
  product: Product;
  variants?: Product[];
  onSampleRequest: (productId: number) => void;
  onBulkInquiry: (productId: number) => void;
}

export default function ProductCard({ product, variants = [], onSampleRequest, onBulkInquiry }: ProductCardProps) {
  const allVariants = variants.length > 0 ? variants : [product];
  const [selectedVariant, setSelectedVariant] = useState<Product>(allVariants[0]);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [addedToCart, setAddedToCart] = useState(false);
  const [addedQuantity, setAddedQuantity] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [viewer, setViewer] = useState<number | null>(null);
  const { addToCart } = useCart();

  const hasMultipleVariants = allVariants.length > 1;

  const handleVariantChange = (variantId: number) => {
    const variant = allVariants.find(v => v.id === variantId);
    if (variant) {
      setSelectedVariant(variant);
      setImageLoaded(false);
      setQuantity(1);
    }
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);
  };

  return (
    <div className="bg-card rounded-xl shadow-warm overflow-hidden border border-border hover:shadow-warm-lg transition-all duration-300 flex flex-col h-full group">
      {/* Image Container - Fixed aspect ratio with full image visibility */}
      <div className="relative bg-gradient-to-b from-muted/50 to-muted p-2 sm:p-4">
        <button
          type="button"
          onClick={() => setViewer(0)}
          aria-label={`Enlarge ${selectedVariant.name} image`}
          className="relative block aspect-square w-full cursor-zoom-in"
        >
          <AppImage
            src={selectedVariant.image}
            alt={selectedVariant.alt}
            fill
            objectFit="contain"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className={`transition-all duration-500 ${imageLoaded ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`}
            onLoad={() => setImageLoaded(true)}
          />
          {!imageLoaded && (
            <div className="absolute inset-0 flex items-center justify-center z-10">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
          )}
        </button>
        {selectedVariant.labelImage && selectedVariant.labelImage !== selectedVariant.image && (
          <button
            type="button"
            onClick={() => setViewer(1)}
            aria-label={`View ${selectedVariant.name} pack label`}
            className="absolute bottom-2 right-2 z-10 h-14 w-14 sm:h-16 sm:w-16 rounded-md border border-border bg-white shadow-warm-sm overflow-hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={selectedVariant.labelImage} alt="" className="h-full w-full object-contain" />
            <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[9px] leading-4 text-center">Label</span>
          </button>
        )}
        {viewer !== null && (
          <Lightbox
            startIndex={viewer}
            onClose={() => setViewer(null)}
            images={[
              { src: selectedVariant.image, alt: selectedVariant.alt, caption: 'Photo' },
              ...(selectedVariant.labelImage && selectedVariant.labelImage !== selectedVariant.image
                ? [{ src: selectedVariant.labelImage, alt: `${selectedVariant.name} pack label`, caption: 'Label' }]
                : []),
            ]}
          />
        )}

        {/* Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-2">
          {selectedVariant.featured && (
            <div className="bg-accent text-accent-foreground px-3 py-1 rounded-full font-cta font-semibold text-xs shadow-warm-sm">
              Featured
            </div>
          )}
          {!selectedVariant.inStock && (
            <div className="bg-destructive text-destructive-foreground px-3 py-1 rounded-full font-cta font-semibold text-xs shadow-warm-sm">
              Out of Stock
            </div>
          )}
        </div>

        {/* Dietary Tags */}
        {selectedVariant.dietary.length > 0 && (
          <div className="absolute bottom-2 left-2 flex flex-wrap gap-1">
            {selectedVariant.dietary.map((diet) => (
              <span
                key={diet}
                className="bg-success/90 text-success-foreground px-2 py-0.5 rounded-full text-xs font-body font-medium backdrop-blur-sm"
              >
                {diet}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-3 sm:p-5 flex flex-col flex-grow">
        {/* Brand */}
        <p className="text-[10px] sm:text-xs font-body font-medium text-muted-foreground uppercase tracking-wider mb-1">
          {selectedVariant.brand}
        </p>

        {/* Product Name */}
        <h3 className="font-headline font-bold text-sm sm:text-lg text-foreground mb-1.5 sm:mb-2 line-clamp-2">
          <Link href={allVariants.length > 1 ? familyPath(selectedVariant) : productPath(selectedVariant)} className="hover:underline">{selectedVariant.name}</Link>
        </h3>

        <Link href={productPath(selectedVariant)} className="text-sm text-primary underline mb-2">{allVariants.length > 1 ? `${selectedVariant.weight} details` : 'Product details'}</Link>

        {/* Price */}
        <div className="flex flex-col gap-0.5 sm:gap-1 mb-2 sm:mb-3">
          <div className="flex items-baseline gap-1 sm:gap-2 flex-wrap">
            <span className="font-headline font-bold text-lg sm:text-2xl text-primary">
              {formatPrice(selectedVariant.sellingPrice)}
            </span>
            <span className="text-xs sm:text-sm font-body text-muted-foreground line-through">
              {formatPrice(selectedVariant.mrp)}
            </span>
          </div>
          <span className="text-[10px] sm:text-xs font-body text-success">
            Save {formatPrice(selectedVariant.mrp - selectedVariant.sellingPrice)} ({Math.round(((selectedVariant.mrp - selectedVariant.sellingPrice) / selectedVariant.mrp) * 100)}% off)
          </span>
        </div>

        {/* Size Selector */}
        {hasMultipleVariants && (
          <div className="mb-2 sm:mb-4">
            <label className="text-[10px] sm:text-xs font-body font-medium text-muted-foreground mb-1 sm:mb-2 block">
              Select Size
            </label>
            <div className="relative">
              <select
                value={selectedVariant.id}
                onChange={(e) => handleVariantChange(Number(e.target.value))}
                className="w-full px-2 sm:px-4 py-1.5 sm:py-2.5 pr-7 sm:pr-10 font-body text-xs sm:text-sm text-foreground bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer transition-all"
              >
                {allVariants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.weight} - {formatPrice(variant.sellingPrice)}
                  </option>
                ))}
              </select>
              <Icon
                name="ChevronDownIcon"
                size={16}
                variant="outline"
                className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
            </div>
          </div>
        )}

        {/* Weight & Prep Time (only show if single variant) */}
        {!hasMultipleVariants && (
          <div className="flex items-center gap-2 sm:gap-4 mb-2 sm:mb-4 text-xs sm:text-sm">
            <div className="flex items-center gap-1">
              <Icon name="ScaleIcon" size={12} variant="outline" className="text-primary sm:w-3.5 sm:h-3.5" />
              <span className="font-body text-foreground">{selectedVariant.weight}</span>
            </div>
            <div className="flex items-center gap-1">
              <Icon name="ClockIcon" size={12} variant="outline" className="text-primary sm:w-3.5 sm:h-3.5" />
              <span className="font-body text-foreground">{selectedVariant.prepTime}</span>
            </div>
          </div>
        )}

        {/* Description */}
        <p className="text-xs sm:text-sm font-body text-muted-foreground line-clamp-2 mb-2 sm:mb-4 hidden sm:block">
          {selectedVariant.description}
        </p>

        {/* Quantity Selector and Add to Cart */}
        <div className="mt-auto space-y-2 sm:space-y-3">
          {/* Quantity Selector */}
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-body font-medium text-foreground">Qty</span>
            <div className="flex items-center gap-1.5 sm:gap-3">
              <button
                onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                disabled={quantity <= 1 || !selectedVariant.inStock}
                className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-md sm:rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Icon name="MinusIcon" size={14} variant="outline" className="sm:w-4 sm:h-4" />
              </button>
              <span className="w-5 sm:w-8 text-center font-headline font-semibold text-sm sm:text-base text-foreground">
                {quantity}
              </span>
              <button
                onClick={() => setQuantity((prev) => prev + 1)}
                disabled={!selectedVariant.inStock}
                className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-md sm:rounded-lg border border-border bg-background hover:bg-muted text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Icon name="PlusIcon" size={14} variant="outline" className="sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>

          {/* Add to Cart Button */}
          <button
            onClick={() => {
              addToCart({
                id: selectedVariant.id,
                name: `${selectedVariant.name} (${selectedVariant.weight})`,
                brand: selectedVariant.brand,
                image: selectedVariant.image,
                weight: selectedVariant.weight,
                price: selectedVariant.sellingPrice,
              }, quantity);
              setAddedQuantity(quantity);
              setAddedToCart(true);
              setQuantity(1);
              setTimeout(() => setAddedToCart(false), 2000);
            }}
            disabled={!selectedVariant.inStock}
            className="w-full px-3 sm:px-4 py-2.5 sm:py-3 font-cta font-semibold text-xs sm:text-sm text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-warm-sm transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 sm:gap-2"
          >
            {addedToCart ? (
              <>
                <Icon name="CheckCircleIcon" size={16} variant="solid" className="sm:w-5 sm:h-5" />
                <span className="hidden sm:inline">{addedQuantity} {addedQuantity === 1 ? 'item' : 'items'} added</span>
                <span className="sm:hidden">Added</span>
              </>
            ) : (
              <>
                <Icon name="ShoppingCartIcon" size={16} variant="outline" className="sm:w-5 sm:h-5" />
                Add to Cart
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
