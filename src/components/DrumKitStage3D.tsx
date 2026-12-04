import React from 'react';
import { DrumPadId } from '../types/drums';

interface DrumKitStage3DProps {
  activePads: Set<DrumPadId>;
  selectedPadId: DrumPadId;
  onHitPad: (padId: DrumPadId, velocity?: number) => void;
  onTriggerDoubleBassRoll: () => void;
}

export const DrumKitStage3D: React.FC<DrumKitStage3DProps> = React.memo(({
  activePads,
  selectedPadId,
  onHitPad,
  onTriggerDoubleBassRoll,
}) => {
  const isHit = (id: DrumPadId) => activePads.has(id);
  const isSel = (id: DrumPadId) => selectedPadId === id;

  const padBtn = (
    padId: DrumPadId,
    label: string,
    shortcut: string,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    fillClass: 'cymbal' | 'shell' | 'kick' | 'hihat'
  ) => {
    const hit = isHit(padId);
    const sel = isSel(padId);

    const palette =
      fillClass === 'cymbal'
        ? { fill: '#D99422', rim: '#FCD34D', glow: 'rgba(245,158,11,0.5)' }
        : fillClass === 'hihat'
        ? { fill: '#CA8A04', rim: '#FDE68A', glow: 'rgba(250,204,21,0.5)' }
        : fillClass === 'kick'
        ? { fill: '#1C1917', rim: '#E5A93C', glow: 'rgba(229,169,60,0.55)' }
        : { fill: '#F5F5F4', rim: '#78716C', glow: 'rgba(229,169,60,0.45)' };

    return (
      <g
        key={padId}
        role="button"
        tabIndex={0}
        aria-label={`${label} (${shortcut})`}
        onPointerDown={(e) => {
          e.preventDefault();
          onHitPad(padId, 0.92);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onHitPad(padId, 0.92);
          }
        }}
        style={{
          cursor: 'pointer',
          transformOrigin: `${cx}px ${cy}px`,
          transform: hit ? 'scale(0.95)' : 'scale(1)',
          transition: 'transform 55ms cubic-bezier(0.2, 0.8, 0.2, 1)',
        }}
      >
        {/* Floor/3D Depth Shadow */}
        <ellipse
          cx={cx}
          cy={cy + (fillClass === 'kick' ? 14 : 10)}
          rx={rx + 4}
          ry={ry * 0.96}
          fill="rgba(0,0,0,0.42)"
        />

        {/* Shell Depth Side for Drums */}
        {fillClass === 'shell' && (
          <path
            d={`M ${cx - rx} ${cy} L ${cx - rx} ${cy + 26} A ${rx} ${ry} 0 0 0 ${cx + rx} ${cy + 26} L ${cx + rx} ${cy} Z`}
            fill="#27272A"
            stroke="#52525B"
            strokeWidth={1.5}
          />
        )}

        {/* Active Strike Ring */}
        {(hit || sel) && (
          <ellipse
            cx={cx}
            cy={cy}
            rx={rx + 6}
            ry={ry + 5}
            fill="none"
            stroke={hit ? '#FBBF24' : '#38BDF8'}
            strokeWidth={hit ? 3 : 1.5}
            opacity={hit ? 0.95 : 0.65}
          />
        )}

        {/* Drum Head / Cymbal Surface */}
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill={
            fillClass === 'cymbal' || fillClass === 'hihat'
              ? 'url(#bronzeCymbalGrad)'
              : fillClass === 'kick'
              ? 'url(#kickDrumGrad)'
              : 'url(#coatedHeadGrad)'
          }
          stroke={hit ? '#FDE68A' : palette.rim}
          strokeWidth={fillClass === 'kick' ? 4 : 2.5}
        />

        {/* Inner Cymbal Lathe Rings or Kick Port */}
        {(fillClass === 'cymbal' || fillClass === 'hihat') && (
          <>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx * 0.68}
              ry={ry * 0.68}
              fill="none"
              stroke="rgba(120, 53, 15, 0.4)"
              strokeWidth={1}
            />
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx * 0.22}
              ry={ry * 0.22}
              fill="#FDE68A"
              stroke="#92400E"
              strokeWidth={1}
            />
            <circle cx={cx} cy={cy} r={3} fill="#18181B" />
          </>
        )}

        {fillClass === 'kick' && (
          <>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx * 0.82}
              ry={ry * 0.82}
              fill="none"
              stroke="rgba(229,169,60,0.45)"
              strokeWidth={1.5}
            />
            <circle cx={cx + rx * 0.36} cy={cy + ry * 0.22} r={14} fill="#09090B" stroke="#52525B" strokeWidth={2} />
          </>
        )}

        {/* Label + Key Shortcut */}
        <text
          x={cx}
          y={cy + (fillClass === 'kick' ? -8 : 3)}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          fill={fillClass === 'shell' ? '#18181B' : '#FFFBEB'}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {label}
        </text>
        <text
          x={cx}
          y={cy + (fillClass === 'kick' ? 10 : 17)}
          textAnchor="middle"
          fontSize={10}
          fontFamily="monospace"
          fontWeight={700}
          fill={fillClass === 'shell' ? '#78716C' : '#FDE68A'}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          [{shortcut}]
        </text>
      </g>
    );
  };

  return (
    <div className="rounded-xl border border-stone-200 bg-gradient-to-b from-stone-900 via-[#12141B] to-[#0A0B0F] p-3 text-white shadow-inner dark:border-white/10 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-amber-300">
            3D Studio Acoustic & Electronic Kit Stage
          </span>
          <span className="hidden text-[11px] text-stone-400 sm:inline">
            Click, touch, or press keyboard keys for zero-latency multi-hit performance
          </span>
        </div>

        <button
          type="button"
          onClick={onTriggerDoubleBassRoll}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/35"
        >
          <span>Double Bass Pedal Roll [B+V]</span>
        </button>
      </div>

      {/* Main 3D Perspective Stage SVG + Mounted Electronic Pads */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-9">
          <svg
            viewBox="0 0 860 390"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Interactive 3D Acoustic Drum Kit"
          >
            <defs>
              <radialGradient id="stageFloorGlow" cx="50%" cy="62%" r="55%">
                <stop offset="0%" stopColor="rgba(229,169,60,0.22)" />
                <stop offset="65%" stopColor="rgba(30,32,42,0.45)" />
                <stop offset="100%" stopColor="rgba(10,11,15,0)" />
              </radialGradient>
              <radialGradient id="bronzeCymbalGrad" cx="42%" cy="38%" r="65%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="45%" stopColor="#D99422" />
                <stop offset="100%" stopColor="#78350F" />
              </radialGradient>
              <radialGradient id="coatedHeadGrad" cx="45%" cy="40%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="72%" stopColor="#E7E5E4" />
                <stop offset="100%" stopColor="#A8A29E" />
              </radialGradient>
              <radialGradient id="kickDrumGrad" cx="48%" cy="45%" r="65%">
                <stop offset="0%" stopColor="#27272A" />
                <stop offset="80%" stopColor="#141418" />
                <stop offset="100%" stopColor="#09090B" />
              </radialGradient>
            </defs>

            {/* Drum Rug & Stage Floor */}
            <ellipse cx={430} cy={250} rx={395} ry={130} fill="url(#stageFloorGlow)" />
            <ellipse
              cx={430}
              cy={262}
              rx={355}
              ry={108}
              fill="none"
              stroke="rgba(255,255,255,0.07)"
              strokeDasharray="6 6"
            />

            {/* Chrome Hardware Rack & Cymbal Stands */}
            <g stroke="#71717A" strokeWidth={4} strokeLinecap="round" fill="none">
              {/* Left Crash Stand */}
              <line x1={165} y1={108} x2={165} y2={305} />
              <line x1={165} y1={305} x2={135} y2={335} />
              <line x1={165} y1={305} x2={195} y2={335} />
              {/* Hi-Hat Stand */}
              <line x1={115} y1={205} x2={115} y2={342} />
              {/* Splash Stand */}
              <line x1={315} y1={72} x2={330} y2={200} strokeWidth={3} />
              {/* Ride & China Stands */}
              <line x1={685} y1={118} x2={685} y2={315} />
              <line x1={765} y1={182} x2={765} y2={332} />
              {/* Central Tom Mount */}
              <path d="M 370 155 Q 430 135 490 155" strokeWidth={5} stroke="#A1A1AA" />
            </g>

            {/* Back Layer Cymbals */}
            {padBtn('splash', 'Splash', 'Z', 315, 72, 48, 22, 'cymbal')}
            {padBtn('crash', 'Crash', 'C', 175, 102, 76, 33, 'cymbal')}
            {padBtn('ride', 'Ride', 'R', 682, 114, 84, 36, 'cymbal')}
            {padBtn('china', 'China', 'X', 768, 185, 68, 30, 'cymbal')}

            {/* Rack Toms + Floor Tom */}
            {padBtn('tom1', 'Tom 1', 'T', 352, 148, 56, 34, 'shell')}
            {padBtn('tom2', 'Tom 2', 'Y', 506, 148, 60, 36, 'shell')}
            {padBtn('floortom', 'Floor Tom', 'U', 628, 238, 72, 42, 'shell')}

            {/* Center 22" Bass Drum (Kick) */}
            {padBtn('kick', 'Bass Kick', 'B', 430, 245, 78, 78, 'kick')}

            {/* Snare & Dual Hi-Hats */}
            {padBtn('snare', 'Snare', 'S', 274, 242, 66, 38, 'shell')}
            {padBtn('hihat_open', 'Open Hat', 'J', 148, 175, 48, 21, 'hihat')}
            {padBtn('hihat_closed', 'Closed Hat', 'H', 108, 226, 56, 25, 'hihat')}

            {/* Double Bass Pedals & Hi-Hat Foot Pedal */}
            <g
              role="button"
              tabIndex={0}
              aria-label="Bass Drum Right Pedal (B)"
              onPointerDown={(e) => {
                e.preventDefault();
                onHitPad('kick', 0.96);
              }}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={448}
                y={328}
                width={52}
                height={48}
                rx={8}
                fill={isHit('kick') ? '#E5A93C' : '#27272A'}
                stroke="#A1A1AA"
                strokeWidth={2}
              />
              <text x={474} y={350} textAnchor="middle" fontSize={10} fontWeight={700} fill={isHit('kick') ? '#090A0D' : '#F4F4F5'}>
                Kick R
              </text>
              <text x={474} y={365} textAnchor="middle" fontSize={9} fontFamily="monospace" fill={isHit('kick') ? '#090A0D' : '#FDE68A'}>
                [B]
              </text>
            </g>

            <g
              role="button"
              tabIndex={0}
              aria-label="Double Bass Left Pedal (V)"
              onPointerDown={(e) => {
                e.preventDefault();
                onHitPad('kick2', 0.96);
              }}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={360}
                y={328}
                width={60}
                height={48}
                rx={8}
                fill={isHit('kick2') ? '#F97316' : '#27272A'}
                stroke="#F59E0B"
                strokeWidth={2}
              />
              <text x={390} y={349} textAnchor="middle" fontSize={10} fontWeight={700} fill={isHit('kick2') ? '#090A0D' : '#FDE68A'}>
                Dbl Kick
              </text>
              <text x={390} y={364} textAnchor="middle" fontSize={9} fontFamily="monospace" fill={isHit('kick2') ? '#090A0D' : '#FDBA74'}>
                [V]
              </text>
            </g>
          </svg>
        </div>

        {/* Mounted Electronic Trigger Pads + Pedal Quick Triggers */}
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-black/35 p-3 lg:col-span-3">
          <div>
            <div className="mb-2 text-xs font-semibold text-stone-200">
              Electronic Drum Pads
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'epad_808', label: '808 Boom', key: '1', color: 'border-red-500/50 hover:bg-red-500/20' },
                  { id: 'epad_clap', label: 'Electro Clap', key: '2', color: 'border-pink-500/50 hover:bg-pink-500/20' },
                  { id: 'epad_zap', label: 'Synth Zap', key: '3', color: 'border-violet-500/50 hover:bg-violet-500/20' },
                  { id: 'epad_cowbell', label: 'Cowbell', key: '4', color: 'border-amber-500/50 hover:bg-amber-500/20' },
                ] as const
              ).map((ep) => {
                const hit = isHit(ep.id);
                const sel = isSel(ep.id);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onHitPad(ep.id, 0.94);
                    }}
                    className={`flex min-h-[68px] flex-col items-start justify-between rounded-lg border p-2.5 text-left transition-transform ${ep.color} ${
                      hit
                        ? 'scale-95 bg-amber-500 text-stone-950'
                        : sel
                        ? 'ring-1 ring-sky-400 bg-white/10'
                        : 'bg-white/5'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-80">[{ep.key}]</span>
                    <span className="text-xs font-bold leading-tight">{ep.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <div className="text-[11px] font-medium text-stone-400">
              Acoustic Pedals & Choke Control
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHitPad('kick', 0.96);
                }}
                className="min-h-[36px] rounded-md border border-amber-500/40 bg-amber-500/15 px-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                Kick R [B]
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHitPad('kick2', 0.96);
                }}
                className="min-h-[36px] rounded-md border border-orange-500/40 bg-orange-500/15 px-2 text-xs font-semibold text-orange-200 hover:bg-orange-500/30"
              >
                Kick L [V]
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHitPad('hihat_closed', 0.85);
                }}
                className="col-span-2 min-h-[34px] rounded-md border border-white/15 bg-white/5 px-2 text-[11px] font-medium text-stone-200 hover:bg-white/15"
              >
                Choke Hi-Hat Pedal [H]
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
