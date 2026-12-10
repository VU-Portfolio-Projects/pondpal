/** A pond seen from above: water inside a bund. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#a8682e" />
      <rect x="6" y="6" width="20" height="20" rx="4.5" fill="#ffffff" />
      <path d="M8.5 15.5c2.5-2.4 5-2.4 7.5 0s5 2.4 7.500 0v6a2.5 2.5 0 0 1-2.5 2.500h-10a2.500 2.500 0 0 1-2.500-2.500z" fill="#0a6b74" />
    </svg>
  );
}
