import type { ReactNode } from 'react'

export function Section({ id, title, children, tone }: { id: string; title: string; children: ReactNode; tone?: 'plain' | 'surface' }) {
  return (
    <section id={id} className={`screen screen-${tone ?? 'plain'}`} aria-labelledby={`${id}-title`}>
      <div className="screen-inner">
        <h2 id={`${id}-title`} className="screen-title">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}
