import { CHARACTERS, type CharacterId } from '@conspiracao/shared';
import { asset } from '../asset';

interface Props { character: CharacterId | null; scale?: number; lost?: boolean; onClick?: (() => void) | undefined; selected?: boolean; className?: string }

/** Carta de identidade. `character` nulo mostra o verso. */
export const Card = ({ character, scale = 1, lost = false, onClick, selected = false, className = '' }: Props) => {
  const style = { width: 96 * scale, height: 144 * scale };
  const face = (
    <>
      <img src={asset(`assets/cards/${character ?? 'verso'}.png`)} alt={character ? CHARACTERS[character].title : 'Carta oculta'} style={style} className={lost ? 'brightness-50 grayscale-[70%]' : ''} />
      {character && (
        <span className="absolute inset-x-0 flex items-center justify-center text-center leading-none text-tinta" style={{ top: 113 * scale, height: 21 * scale, fontSize: Math.max(11, 13 * scale) }}>
          {CHARACTERS[character].title}
        </span>
      )}
      {selected && <span className="absolute inset-0 outline-3 outline-offset-2 outline-ouro" />}
    </>
  );
  const shared = `relative block shrink-0 ${className}`;
  return onClick
    ? <button type="button" aria-pressed={selected} onClick={onClick} style={style} className={`${shared} cursor-pointer transition-transform hover:-translate-y-2`}>{face}</button>
    : <div style={style} className={shared}>{face}</div>;
};

/** Vira do verso para a frente. */
export const FlipCard = ({ character, scale }: { character: CharacterId; scale: number }) => (
  <div className="virar relative" style={{ width: 96 * scale, height: 144 * scale }}>
    <Card character={character} scale={scale} className="!absolute inset-0" />
    <div className="absolute inset-0" style={{ transform: 'rotateY(180deg)' }}><Card character={null} scale={scale} /></div>
  </div>
);
