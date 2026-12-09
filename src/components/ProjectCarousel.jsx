import { useState, useEffect, useRef } from 'react'
import './ProjectCarousel.css'

// Load and decode an image before showing it, so the switch never shows a
// blank frame or stutters while the browser decodes.
function preload(src) {
  const img = new Image()
  img.decoding = 'async'
  img.src = src
  return img.decode ? img.decode().catch(() => {}) : Promise.resolve()
}

export default function ProjectCarousel({ images = [], alt = '', className = '', interval = 3500 }) {
  const [idx, setIdx] = useState(0)
  const [prev, setPrev] = useState(null)
  const idxRef = useRef(0)
  const rootRef = useRef(null)
  const visibleRef = useRef(false)

  // Only rotate while the carousel is on screen.
  useEffect(() => {
    const el = rootRef.current
    if (!el || !('IntersectionObserver' in window)) { visibleRef.current = true; return }
    const io = new IntersectionObserver(([e]) => { visibleRef.current = e.isIntersecting }, { rootMargin: '100px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (images.length < 2) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let cancelled = false
    let busy = false
    const id = setInterval(() => {
      if (busy || !visibleRef.current || document.hidden) return
      busy = true
      const current = idxRef.current
      const next = (current + 1) % images.length
      preload(images[next]).then(() => {
        busy = false
        if (cancelled) return
        idxRef.current = next
        setPrev(images[current])
        setIdx(next)
        // Warm the one after, so it is ready for the next tick.
        preload(images[(next + 1) % images.length])
      })
    }, interval)
    return () => { cancelled = true; clearInterval(id) }
  }, [images, interval])

  if (images.length === 0) return null

  return (
    <div className="project-carousel" ref={rootRef}>
      {prev && (
        <img
          key={`prev-${prev}`}
          src={prev}
          alt=""
          aria-hidden="true"
          className={`${className} project-carousel__img project-carousel__img--prev`}
          decoding="async"
        />
      )}
      <img
        key={images[idx]}
        src={images[idx]}
        alt={`${alt} ${idx + 1}`}
        className={`${className} project-carousel__img project-carousel__img--current`}
        loading={prev ? 'eager' : 'lazy'}
        decoding="async"
      />
    </div>
  )
}
