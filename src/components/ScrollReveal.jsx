import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const SELECTOR = '[data-reveal], [data-stagger]'

export default function ScrollReveal() {
  const { pathname } = useLocation()

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    )

    const watch = (root) => {
      if (!(root instanceof Element)) return
      const els = root.matches(SELECTOR) ? [root] : []
      els.push(...root.querySelectorAll(SELECTOR))
      els.forEach((el) => {
        if (!el.classList.contains('revealed')) observer.observe(el)
      })
    }

    watch(document.body)

    // Les pages sont chargées à la demande (React.lazy) : on observe aussi
    // les éléments ajoutés après coup.
    const mutations = new MutationObserver((records) => {
      records.forEach((r) => r.addedNodes.forEach(watch))
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      observer.disconnect()
    }
  }, [pathname])

  return null
}
