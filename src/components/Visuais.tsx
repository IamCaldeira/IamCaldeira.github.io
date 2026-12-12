// Cenas animadas no topo dos cartões do Pharos e do MyAcademy. Estilos em src/visuais.css.
// O movimento ao longo de caminhos usa <animateMotion> (funciona em todos os navegadores);
// quem pede menos movimento no sistema vê a cena parada.

const parado = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const VOLTA = 9 // segundos para o carro percorrer a rota

const ROTA = 'M40 196 L110 196 L110 120 L196 120 L196 64 L300 64 L300 150 L362 150'
// Paradas de foto: x, y e distância percorrida até ali (a rota tem 540 de comprimento),
// para a piscada acontecer quando o carro passa.
const PARADAS: [number, number, number][] = [
  [110, 196, 70], [110, 120, 146], [196, 120, 232], [196, 64, 288], [300, 64, 392], [300, 150, 478],
]
const COMPRIMENTO = 540

export function PharosVisual() {
  const mover = !parado()
  return (
    <svg className="vis vis--pharos" viewBox="0 0 400 260" aria-hidden="true">
      <defs>
        <pattern id="ph-grade" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="rgba(142,162,255,.07)" />
        </pattern>
        <linearGradient id="ph-feixe" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ff5330" stopOpacity="0" />
          <stop offset="1" stopColor="#ff5330" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill="url(#ph-grade)" />

      {/* quarteirões da cidade */}
      <g className="ph-quadras">
        <rect x="128" y="138" width="52" height="40" /><rect x="214" y="82" width="68" height="50" />
        <rect x="40" y="40" width="54" height="62" /><rect x="318" y="84" width="48" height="46" />
        <rect x="214" y="150" width="68" height="40" />
      </g>

      {/* radar */}
      <g transform="translate(300 64)">
        <circle className="ph-anel" r="74" /><circle className="ph-anel" r="48" /><circle className="ph-anel" r="22" />
        <g className="ph-varredura"><path d="M0 0 L74 0 A74 74 0 0 0 64 -37 Z" fill="url(#ph-feixe)" /></g>
      </g>

      {/* rota: trilha apagada, trilha percorrida e o carro */}
      <path className="ph-trilha" d={ROTA} />
      <path className="ph-percorrida" d={ROTA} pathLength={1} />
      {PARADAS.map(([x, y, dist], i) => {
        const atraso = { animationDelay: `${((dist / COMPRIMENTO) * VOLTA).toFixed(2)}s` }
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <rect className="ph-parada" x="-6" y="-6" width="12" height="12" style={atraso} />
            <circle className="ph-flash" r="6" style={atraso} />
          </g>
        )
      })}
      <g className="ph-carro" transform={mover ? undefined : 'translate(196 64)'}>
        <circle className="ph-carro-halo" r="5" />
        <circle r="5" />
        {mover && <animateMotion dur={`${VOLTA}s`} repeatCount="indefinite" path={ROTA} />}
      </g>

      {/* destino com pulso de GPS */}
      <g transform="translate(362 150)">
        <circle className="ph-ping" r="6" /><circle className="ph-ping ph-ping--2" r="6" />
        <circle r="4" fill="#dcdfff" />
      </g>

      <g className="ph-legenda">
        <text x="22" y="28">GPS · 19.79°S 42.14°W</text>
        <text x="378" y="28" textAnchor="end">ROTEIRO · 11 FOTOS</text>
      </g>
    </svg>
  )
}

const ORBITAS = [{ rot: 0, dur: 9 }, { rot: 60, dur: 12 }, { rot: 120, dur: 15 }]
const ELIPSE = 'M-92 0 A92 36 0 1 0 92 0 A92 36 0 1 0 -92 0'

export function AcademyVisual() {
  const mover = !parado()
  return (
    <svg className="vis vis--academy" viewBox="0 0 400 260" aria-hidden="true">
      <g transform="translate(200 94)">
        {ORBITAS.map((o, i) => (
          <g key={o.rot} transform={`rotate(${o.rot})`}>
            <path className="ac-orbita" d={ELIPSE} />
            <g className="ac-planeta" transform={mover ? undefined : `translate(${i % 2 ? 92 : -92} 0)`}>
              <circle r={i === 0 ? 5 : 4} />
              {mover && <animateMotion dur={`${o.dur}s`} begin={`${-i * 3}s`} repeatCount="indefinite" path={ELIPSE} />}
            </g>
          </g>
        ))}
        <circle className="ac-pulso" r="24" /><circle className="ac-pulso ac-pulso--2" r="24" />
        <circle className="ac-play" r="24" />
        <path d="M-6 -10 L11 0 L-6 10 Z" fill="#fff" />
      </g>

      {/* legenda da aula surgindo linha a linha */}
      <g className="ac-legenda" transform="translate(48 180)">
        <rect className="ac-linha ac-linha--1" width="170" height="6" rx="3" />
        <rect className="ac-linha ac-linha--2" y="12" width="118" height="6" rx="3" />
      </g>

      {/* linha do tempo da aula: progresso e anotação no minuto */}
      <g transform="translate(48 214)">
        <rect className="ac-trilho" width="304" height="4" rx="2" />
        <rect className="ac-progresso" width="304" height="4" rx="2" />
        <g className="ac-nota" transform="translate(196 -4)"><path d="M0 0 L6 -9 L-6 -9 Z" /></g>
      </g>
      <g className="ac-tempo">
        <text x="352" y="194" textAnchor="end">AULA 03</text>
        <text x="22" y="28">MÓDULOS · PROGRESSO</text>
      </g>
    </svg>
  )
}
