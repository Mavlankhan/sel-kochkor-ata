export const SLIDES = ['title', 's2', 'coherence', 'rain', 'matrix', 'unseen'] as const
export type SlideId = (typeof SLIDES)[number]
