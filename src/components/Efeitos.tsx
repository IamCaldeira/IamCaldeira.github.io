import { useEffect, useRef } from 'react'

const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Rede de partículas ao fundo, que foge do ponteiro. */
export function FieldCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const parado = reduzMovimento()
    let w = 0, h = 0, frame = 0
    const ptr = { x: -1000, y: -1000, tx: -1000, ty: -1000 }
    const ps = Array.from({ length: 92 }, (_, i) => ({
      x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.16, vy: (Math.random() - 0.5) * 0.16, phase: i * 0.7,
    }))

    const resize = () => {
      const r = Math.min(devicePixelRatio || 1, 2)
      w = document.documentElement.clientWidth; h = innerHeight
      canvas.width = w * r; canvas.height = h * r
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`
      ctx.setTransform(r, 0, 0, r, 0, 0)
    }
    const draw = (t = 0) => {
      ctx.clearRect(0, 0, w, h)
      ptr.x += (ptr.tx - ptr.x) * 0.08; ptr.y += (ptr.ty - ptr.y) * 0.08
      const sc = scrollY * 0.0002
      ps.forEach((p, i) => {
        if (!parado) { p.x += p.vx / w; p.y += p.vy / h + Math.sin(t * 0.0004 + p.phase) * 0.00002 }
        if (p.x < 0) p.x = 1; if (p.x > 1) p.x = 0; if (p.y < 0) p.y = 1; if (p.y > 1) p.y = 0
        const x = p.x * w, y = ((p.y + sc) % 1) * h
        const dx = ptr.x - x, dy = ptr.y - y, d = Math.hypot(dx, dy)
        if (!parado && d < 180 && d > 1) { p.x -= (dx / d) * 0.0001; p.y -= (dy / d) * 0.0001 }
        ctx.beginPath(); ctx.arc(x, y, i % 9 === 0 ? 1.8 : 0.9, 0, Math.PI * 2)
        ctx.fillStyle = i % 9 === 0 ? 'rgba(255,83,48,.75)' : 'rgba(184,196,255,.28)'; ctx.fill()
        ps.slice(i + 1, i + 7).forEach((o) => {
          const ox = o.x * w, oy = ((o.y + sc) % 1) * h, dd = Math.hypot(x - ox, y - oy)
          if (dd < 105) {
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ox, oy)
            ctx.strokeStyle = `rgba(156,171,235,${(1 - dd / 105) * 0.14})`; ctx.stroke()
          }
        })
      })
      if (!parado) frame = requestAnimationFrame(draw)
    }
    const move = (e: PointerEvent) => { ptr.tx = e.clientX; ptr.ty = e.clientY }

    resize(); draw()
    addEventListener('resize', resize)
    addEventListener('pointermove', move)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', resize); removeEventListener('pointermove', move) }
  }, [])

  return <canvas ref={ref} className="field-canvas" aria-hidden="true" />
}

/** Cursor próprio (só em telas com mouse). */
export function Cursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !matchMedia('(pointer: fine)').matches) return
    let x = -100, y = -100, tx = -100, ty = -100, frame = 0
    const move = (e: MouseEvent) => {
      tx = e.clientX; ty = e.clientY
      const alvo = e.target instanceof Element ? e.target.closest('a,button,.magnet') : null
      el.classList.toggle('cursor--active', Boolean(alvo))
    }
    const loop = () => {
      x += (tx - x) * 0.16; y += (ty - y) * 0.16
      el.style.transform = `translate3d(${x}px,${y}px,0)`
      frame = requestAnimationFrame(loop)
    }
    addEventListener('mousemove', move); loop()
    return () => { cancelAnimationFrame(frame); removeEventListener('mousemove', move) }
  }, [])

  return <div ref={ref} className="cursor" aria-hidden="true"><i /></div>
}

/** Barra de progresso da rolagem, no topo. */
export function Progress() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight
      if (ref.current) ref.current.style.transform = `scaleX(${max ? scrollY / max : 0})`
    }
    onScroll()
    addEventListener('scroll', onScroll, { passive: true })
    return () => removeEventListener('scroll', onScroll)
  }, [])

  return <div ref={ref} className="progress" />
}
