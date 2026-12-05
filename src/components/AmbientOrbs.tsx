interface AmbientOrbsProps {
  variant?: 'hero' | 'catalog' | 'support' | 'about' | 'subtle' | 'global';
}

export function AmbientOrbs({ variant = 'subtle' }: AmbientOrbsProps) {
  /* Global fixed matte slow-drifting pastel canvas — understated, zero sharp glare, makes Liquid Glass shine */
  if (variant === 'global') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
      >
        <div className="animate-orb-slow absolute -top-28 -right-24 h-[34rem] w-[34rem] rounded-full bg-indigo-300/24 blur-[110px]" />
        <div className="animate-orb-drift absolute top-[22%] -left-28 h-[32rem] w-[32rem] rounded-full bg-sky-300/26 blur-[115px]" />
        <div className="animate-orb-slow absolute top-[54%] right-[12%] h-[28rem] w-[28rem] rounded-full bg-violet-300/22 blur-[120px]" />
        <div className="animate-orb-drift absolute -bottom-24 left-[18%] h-[30rem] w-[30rem] rounded-full bg-cyan-200/26 blur-[115px]" />
        {/* Soft matte veil so animated blobs stay velvety, low-glare and understated */}
        <div className="absolute inset-0 bg-[#e6ecf7]/45" />
      </div>
    );
  }

  /* Local section accents — strictly soft, matte, heavily blurred washes (no loud bright dots) */
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none"
      >
        <div className="animate-orb-slow absolute -top-16 -right-12 h-80 w-80 rounded-full bg-violet-300/22 blur-[90px]" />
        <div className="animate-orb-drift absolute top-16 -left-16 h-80 w-80 rounded-full bg-sky-300/24 blur-[95px]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none"
    >
      <div className="animate-orb-drift absolute top-0 left-[2%] h-72 w-72 rounded-full bg-sky-300/18 blur-[95px]" />
      <div className="animate-orb-slow absolute bottom-0 right-[2%] h-72 w-72 rounded-full bg-indigo-300/18 blur-[95px]" />
    </div>
  );
}
