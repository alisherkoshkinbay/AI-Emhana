import type { ReactElement } from 'react'

/** Illustration of a modern glass clinic building (pure SVG, no external images). */
export default function Building() {
  const cols = 7, rows = 6
  const windows: ReactElement[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const light = (r * 3 + c * 5) % 7 === 0
      windows.push(<rect key={`a${r}-${c}`} x={168 + c * 34} y={118 + r * 40} width={28} height={32} rx={2}
        fill={light ? 'url(#winLight)' : 'url(#win)'} />)
    }
  }
  const side: ReactElement[] = []
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      side.push(<rect key={`b${r}-${c}`} x={430 + c * 30} y={198 + r * 38} width={24} height={30} rx={2} fill="url(#win)" opacity={.92} />)
    }
  }
  return (
    <svg className="building" viewBox="0 0 600 460" role="img" aria-label="Заманауи емхана ғимараты">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe2ff" /><stop offset="1" stopColor="#f3f7ff" />
        </linearGradient>
        <linearGradient id="win" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b8def" /><stop offset=".55" stopColor="#8fb8ff" /><stop offset="1" stopColor="#3b6fd8" />
        </linearGradient>
        <linearGradient id="winLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bcd6ff" /><stop offset="1" stopColor="#e8f1ff" />
        </linearGradient>
        <linearGradient id="wall" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#e4ecfa" />
        </linearGradient>
        <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#60a5fa" stopOpacity=".55" /><stop offset="1" stopColor="#60a5fa" stopOpacity="0" />
        </linearGradient>
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10" /></filter>
      </defs>

      <rect x="0" y="0" width="600" height="460" rx="28" fill="url(#sky)" />
      <ellipse cx="120" cy="80" rx="70" ry="18" fill="#fff" opacity=".7" />
      <ellipse cx="470" cy="60" rx="90" ry="20" fill="#fff" opacity=".6" />

      {/* main tower */}
      <rect x="150" y="96" width="262" height="292" rx="6" fill="url(#wall)" />
      <rect x="150" y="96" width="262" height="14" rx="4" fill="#dbe6f7" />
      {windows}
      {/* side wing */}
      <rect x="418" y="176" width="140" height="212" rx="6" fill="#eef3fc" />
      {side}
      {/* entrance canopy */}
      <rect x="200" y="352" width="190" height="10" rx="3" fill="#ffffff" />
      <rect x="236" y="362" width="118" height="26" fill="url(#win)" />
      <rect x="292" y="362" width="2" height="26" fill="#dbe6f7" />

      {/* medical cross sign */}
      <g transform="translate(250 34)">
        <rect width="62" height="62" rx="16" fill="#2563eb" />
        <path d="M24 12h14v12h12v14H38v12H24V38H12V24h12z" fill="#fff" />
      </g>
      <rect x="280" y="96" width="2" height="0" />

      {/* glowing path */}
      <path d="M40 430 C 200 400, 380 400, 560 430" stroke="#60a5fa" strokeWidth="6" fill="none" opacity=".5" filter="url(#soft)" />
      <rect x="0" y="388" width="600" height="72" rx="0" fill="#e6eefb" />
      <rect x="0" y="388" width="600" height="4" fill="#d3e0f5" />

      {/* trees */}
      {[[70, 360, 34], [112, 372, 24], [512, 366, 28], [560, 372, 22]].map(([x, y, r], i) => (
        <g key={i}>
          <rect x={x - 3} y={y} width="6" height={392 - y + 6} fill="#7a8fae" />
          <circle cx={x} cy={y - r * .4} r={r} fill="#3fae7a" />
          <circle cx={x - r * .35} cy={y - r * .6} r={r * .6} fill="#5cc794" />
        </g>
      ))}
    </svg>
  )
}
