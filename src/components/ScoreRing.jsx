const colorFor = s => (s >= 85 ? '#16a34a' : s >= 70 ? '#2563eb' : s >= 50 ? '#d97706' : '#dc2626')

/** Circular ATS-score gauge. Shared by the resume builder and ATS checker. */
export function ScoreRing({ score = 0, size = 132, stroke = 10, sub }) {
  const safe = Math.max(0, Math.min(100, Math.round(score)))
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - safe / 100)
  const col = colorFor(safe)
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border2)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={stroke}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.6s ease, stroke 0.3s ease' }}
        />
      </svg>
      <div className="score-ring-center">
        <div className="score-ring-num" style={{ color: col }}>{safe}</div>
        <div className="score-ring-max">/ 100</div>
        {sub && <div className="score-ring-sub" style={{ color: col }}>{sub}</div>}
      </div>
    </div>
  )
}
