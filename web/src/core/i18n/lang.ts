import { createContext, useContext } from 'react'
import type { LocalText } from '../data/types'

export type Lang = 'ru' | 'en'

export const LangContext = createContext<Lang>('ru')

export function useLang(): Lang {
  return useContext(LangContext)
}

/** Language from ?lang=en; Russian by default. */
export function langFromUrl(): Lang {
  return new URLSearchParams(window.location.search).get('lang') === 'en' ? 'en' : 'ru'
}

export function pick(text: LocalText, lang: Lang): string {
  return text[lang]
}
