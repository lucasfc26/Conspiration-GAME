import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { asset } from '../asset';
import { S } from '../i18n';
import { audio } from '../services/audio';
import { useGame } from '../stores/game';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { tone?: 'pedra' | 'ouro' | 'vinho' }
export const Button = ({ tone = 'pedra', className = '', onClick, ...rest }: ButtonProps) => (
  <button
    type="button"
    className={`botao ${tone === 'pedra' ? '' : `botao-${tone}`} ${className}`}
    onClick={(e) => { audio.play('clique', 0.5); onClick?.(e); }}
    {...rest}
  />
);

export const Icon = ({ name, size = 32, className = '', alt = '' }: { name: string; size?: number; className?: string; alt?: string }) => (
  <img src={asset(`assets/icons/${name}.png`)} width={size} height={size} alt={alt} className={`shrink-0 ${className}`} />
);

export const Coin = ({ size = 18 }: { size?: number }) => (
  <span aria-hidden className="inline-block shrink-0" style={{ width: size, height: size, background: `url(${asset('assets/effects/moeda.png')}) 0 0 / 600% 100%`, imageRendering: 'pixelated' }} />
);

export const Modal = ({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); before?.focus(); };
    // Só ao abrir: onClose muda a cada render e não deve roubar o foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#05040ad9] p-3" data-alvo onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal aria-label={title} className={`painel surgir flex max-h-[92vh] w-full flex-col outline-none ${wide ? 'max-w-[72rem]' : 'max-w-[36rem]'}`}>
        <div className="flex items-center justify-between gap-4 px-3 pt-1">
          <h2 className="font-titulo text-4xl text-ouro">{title}</h2>
          <Button onClick={onClose}>{S.settings.close}</Button>
        </div>
        <div className="min-h-0 overflow-y-auto p-3">{children}</div>
      </div>
    </div>
  );
};

/** Barra de tempo desenhada fora do ciclo do React. */
export const TimerBar = ({ className = '' }: { className?: string }) => {
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const deadline = useGame((s) => s.deadline);
  const totalMs = useGame((s) => s.totalMs);
  useEffect(() => {
    if (deadline === null || !totalMs) return;
    let frame = 0;
    const tick = () => {
      const left = Math.max(0, Math.min(totalMs, deadline - performance.now()));
      const seconds = Math.ceil(left / 1000);
      if (bar.current) {
        bar.current.style.width = `${(left / totalMs) * 100}%`;
        bar.current.style.background = seconds <= 5 ? '#b23a44' : '#d5a84b';
      }
      if (label.current) label.current.textContent = `${seconds} s`;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [deadline, totalMs]);
  if (deadline === null) return null;
  return (
    <div className={`flex items-center gap-2 ${className}`} role="timer">
      <div className="h-2 flex-1 border border-[#0b0910] bg-[#0b0910]"><div ref={bar} className="h-full" /></div>
      <span ref={label} className="w-10 text-right tabular-nums" />
    </div>
  );
};
