// A padel racket: solid head with holes and a short handle
const HOLES = [[12, 5.1], [8.9, 7.1], [15.1, 7.1], [12, 8.9], [8.9, 10.8], [15.1, 10.8], [12, 12.6]]

export default function PadelIcon({ size = 22 }) {
  const holes = HOLES.map(([x, y]) => `M${x} ${y - 1.05}a1.05 1.05 0 1 0 0 2.1a1.05 1.05 0 1 0 0-2.1Z`).join('')
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <g transform="rotate(40 12 12)">
        <path fillRule="evenodd" d={`M12 1C16.7 1 20 4.4 20 8.8c0 3.3-2 5.5-4.200 6.800-1 .600-1.600 1.300-1.700 2.200H9.900c-.100-.900-.700-1.600-1.700-2.200C6 14.300 4 12.100 4 8.800 4 4.400 7.300 1 12 1Z${holes}`} />
        <path d="M10.200 18.600h3.600v3.500a1.8 1.8 0 0 1-3.600 0Z" />
      </g>
    </svg>
  )
}
