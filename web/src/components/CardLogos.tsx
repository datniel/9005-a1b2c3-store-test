import type { CardBrand } from '../types';

/** Inline SVG logos for VISA and MasterCard. */

export function VisaLogo({ dimmed }: { dimmed?: boolean }) {
  return (
    <svg
      className={`card-logo ${dimmed ? 'dimmed' : 'active'}`}
      viewBox="0 0 48 32"
      width="48"
      height="32"
      role="img"
      aria-label="VISA"
    >
      <rect width="48" height="32" rx="4" fill="#1A1F71" />
      <text
        x="24"
        y="21"
        textAnchor="middle"
        fontFamily="Arial, sans-serif"
        fontSize="12"
        fontStyle="italic"
        fontWeight="bold"
        fill="#FFFFFF"
      >
        VISA
      </text>
    </svg>
  );
}

export function MasterCardLogo({ dimmed }: { dimmed?: boolean }) {
  return (
    <svg
      className={`card-logo ${dimmed ? 'dimmed' : 'active'}`}
      viewBox="0 0 48 32"
      width="48"
      height="32"
      role="img"
      aria-label="MasterCard"
    >
      <rect width="48" height="32" rx="4" fill="#F7F7F7" stroke="#DDD" />
      <circle cx="19" cy="16" r="9" fill="#EB001B" />
      <circle cx="29" cy="16" r="9" fill="#F79E1B" fillOpacity="0.9" />
      <path d="M24 9.2a9 9 0 0 1 0 13.6 9 9 0 0 1 0-13.6z" fill="#FF5F00" />
    </svg>
  );
}

export function CardBrandLogos({ brand }: { brand: CardBrand }) {
  return (
    <div className="card-logos" data-testid="card-logos">
      <VisaLogo dimmed={brand !== 'UNKNOWN' && brand !== 'VISA'} />
      <MasterCardLogo dimmed={brand !== 'UNKNOWN' && brand !== 'MASTERCARD'} />
    </div>
  );
}
