import React from 'react';
import { BRAND } from '../features/brand/brand';

interface BrandMarkProps {
  /** Velicina kvadrata u px. */
  size?: number;
  /** Dodatne klase za wrapper. */
  className?: string;
  /** Prikazi "DoIT" rec pored znaka. */
  showWordmark?: boolean;
  /** Klase za rec (velicina/boja). */
  wordmarkClassName?: string;
}

/** Champagne znak "D" — isti motiv kao Android ikona i splash. */
export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 36,
  className = '',
  showWordmark = false,
  wordmarkClassName = '',
}) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <span
      aria-hidden="true"
      data-testid="brand-mark"
      className="flex shrink-0 items-center justify-center bg-[#c6a667] font-heading font-bold leading-none text-[#14120e]"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.62),
        borderRadius: Math.round(size * 0.24),
      }}
    >
      {BRAND.initial}
    </span>
    {showWordmark && (
      <span className={`font-heading font-semibold tracking-tight ${wordmarkClassName}`}>{BRAND.name}</span>
    )}
  </span>
);
