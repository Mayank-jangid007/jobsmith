// The three sheets share a projection with the stacked Jobsmith mark.
export function Stack() {
  return (
    <svg viewBox="0 0 520 440" className="w-full max-w-lg justify-self-center" fill="none" aria-hidden="true">
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="0.95" fill="#404040"/>
        </pattern>
        <pattern id="mesh" width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M0 16V0H16" stroke="#474747"/>
        </pattern>
        <rect id="sheet" width="232" height="264" rx="16"/>
      </defs>
      <rect x="16" y="16" width="488" height="408" fill="url(#dots)"/>
      <path stroke="#888" d="M30 52h12m-6-6v12m438-6h12m-6-6v12M30 388h12m-6-6v12m438-6h12m-6-6v12"/>
      <path d="M62 155v123m396-123v123M247 40v120m26 117v130" stroke="#aaa" strokeDasharray="3 5"/>
      {[154, 101, 48].map((y, index) => (
        <g key={y} transform={`matrix(.82 .46 -.71 .41 258 ${y})`}>
          <use href="#sheet" y="6" fill="#131313" stroke="#888"/>
          <use href="#sheet" fill={index === 2 ? "#fafafa" : "#101010"} stroke="white" strokeWidth="1.5"/>
          {index < 2 ? <use href="#sheet" fill="url(#mesh)"/> : (
            <>
              <circle cx="46" cy="47" r="24" fill="#141414"/>
              <circle cx="46" cy="41" r="7" fill="white"/>
              <path d="M33 59q13-20 26 0" fill="white"/>
              <path d="M85 40h106M26 101h54m-54 71h54" stroke="#161616" strokeWidth="9" strokeLinecap="round"/>
              <path d="M85 57h70M26 121h178M26 135h142M26 192h178M26 206h160M26 220h104" stroke="#aaa" strokeWidth="6" strokeLinecap="round"/>
            </>
          )}
        </g>
      ))}
      <circle cx="385" cy="210" r="38" fill="#080808" stroke="white" strokeWidth="2"/>
      <path d="m369 210 11 11 21-23" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  )
}
