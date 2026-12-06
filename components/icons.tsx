/** Line icons. Decorative ones are hidden from screen readers by the caller. */
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const ArrowRight = (p: IconProps) => (
  <Icon strokeWidth={2.4} {...p}>
    <path d="M5 12h14" />
    <path d="m13 6 6 6-6 6" />
  </Icon>
);

export const ArrowLeft = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 12H5" />
    <path d="m11 6-6 6 6 6" />
  </Icon>
);

export const Trash = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 7h16" />
    <path d="M9 7V4.5h6V7" />
    <path d="M6.5 7l1 13h9l1-13" />
    <path d="M10 11v5.5M14 11v5.5" />
  </Icon>
);

/** A quill: the invitation to write. */
export const Quill = (p: IconProps) => (
  <Icon strokeWidth={1.7} {...p}>
    <path d="M20 4c-6 0-11 3.5-13 9l-2 7 7-2c5.5-2 9-7 9-13z" />
    <path d="M5 20 13 12" />
    <path d="M10.5 15H15" />
  </Icon>
);

export const Plus = (p: IconProps) => (
  <Icon strokeWidth={2.4} {...p}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);

export const Check = (p: IconProps) => (
  <Icon strokeWidth={2.6} {...p}>
    <path d="m5 12.5 4.2 4.2L19 7" />
  </Icon>
);

export const Close = (p: IconProps) => (
  <Icon {...p}>
    <path d="m6 6 12 12" />
    <path d="M18 6 6 18" />
  </Icon>
);

export const External = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 17 17 7" />
    <path d="M9 7h8v8" />
  </Icon>
);

/** The gold star of a wish that is ready. */
export function WishStar({ size = 24 }: { size?: number }) {
  return (
    <svg className="wish-star" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2.6 2.85 6 6.55.9-4.75 4.55 1.15 6.5L12 17.5l-5.8 3.05 1.15-6.5L2.6 9.5l6.55-.9z" />
    </svg>
  );
}

/** Three crowns: the mark of the app. */
export function Crowns({ busy = false }: { busy?: boolean }) {
  return (
    <svg
      className={busy ? "crowns-busy" : undefined}
      width="58"
      height="16"
      viewBox="0 0 58 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M2 13.5 1 4.5 5.5 8 9 2 12.5 8 17 4.5 16 13.5Z" />
      <path d="M22 13.5 21 4.5 25.5 8 29 2 32.5 8 37 4.5 36 13.5Z" />
      <path d="M42 13.5 41 4.5 45.5 8 49 2 52.5 8 57 4.5 56 13.5Z" />
    </svg>
  );
}

/** The crown pressed into the wax seal. */
export function SealCrown() {
  return (
    <svg width="28" height="22" viewBox="0 0 28 22" fill="currentColor" aria-hidden="true">
      <path d="M3 18.5 1.5 6l6.5 4.8L14 2l6 8.8L26.5 6 25 18.5Z" />
      <rect x="3" y="19.5" width="22" height="1.6" rx="0.8" />
    </svg>
  );
}
