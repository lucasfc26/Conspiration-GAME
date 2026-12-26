import { useSyncExternalStore } from 'react';

const subscribe = (run: () => void) => {
  window.addEventListener('resize', run);
  return () => window.removeEventListener('resize', run);
};
const useMedia = (query: string) => useSyncExternalStore(subscribe, () => matchMedia(query).matches);
/** Histórico sempre aberto só quando sobra largura. */
export const useWide = () => useMedia('(min-width: 1100px)');
/** Mesma condição da variável --escala no CSS. */
export const useCardScale = () => (useMedia('(min-height: 830px) and (min-width: 1180px)') ? 2 : 1);
export const useCompact = () => useMedia('(max-width: 760px)');
export const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
