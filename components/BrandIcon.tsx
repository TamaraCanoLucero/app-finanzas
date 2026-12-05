// Ícono de la app como JSX (sirve para la página de login y para generar los PNG).
export function BrandIcon({ size, rounded = true }: { size: number; rounded?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size}>
      <rect width="64" height="64" rx={rounded ? 16 : 0} fill="#2b4c6f" />
      <path
        d="M16 46 L16 34 M26 46 L26 26 M36 46 L36 30 M46 46 L46 18"
        fill="none"
        stroke="#e3eaf2"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
