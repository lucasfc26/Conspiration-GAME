import Phaser from 'phaser';
import { ChamberScene } from '../scenes/ChamberScene';

/** Cria o canvas em resolução física, para que os pixels fiquem nítidos em telas de alta densidade. */
export const mountStage = (parent: HTMLElement) => {
  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    return { w: Math.round(window.innerWidth * dpr), h: Math.round(window.innerHeight * dpr) };
  };
  const first = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: first.w,
    height: first.h,
    backgroundColor: '#07060d',
    pixelArt: true,
    banner: false,
    audio: { noAudio: true },
    input: { mouse: false, touch: false, keyboard: false },
    scale: { mode: Phaser.Scale.NONE },
    scene: [ChamberScene],
  });
  window.addEventListener('resize', () => {
    const s = size();
    game.scale.resize(s.w, s.h);
  });
  return game;
};
