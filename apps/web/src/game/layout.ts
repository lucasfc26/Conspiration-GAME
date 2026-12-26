/** Posição dos lugares ao redor da mesa, em pixels da arte. Sem dependências para poder ser usada também pelas ferramentas. */
export interface Seat {
  x: number;
  /** Linha da base do sprite. */
  y: number;
  /** Quem senta do lado de cá da mesa aparece de costas. */
  back: boolean;
}
interface TableShape { x: number; y: number; rx: number; ry: number }

const TOP_ROW: Record<number, number[]> = {
  2: [-92, 92],
  3: [-136, 0, 136],
  4: [-158, -56, 56, 158],
  5: [-160, -80, 0, 80, 160],
};

/** O índice 0 é sempre quem está olhando (embaixo, ao centro); os demais seguem em sentido horário. */
export const seatLayout = (players: number, t: TableShape): Seat[] => {
  const rim = (dx: number) => t.ry * Math.sqrt(Math.max(0, 1 - (dx / t.rx) ** 2));
  const top = (dx: number): Seat => ({ x: t.x + dx, y: t.y - rim(dx) + 17, back: false });
  const front = (dx: number): Seat => ({ x: t.x + dx, y: t.y + rim(dx) + 60, back: true });
  const opponents = players - 1;
  const row = TOP_ROW[Math.min(5, opponents > 5 ? opponents - 2 : opponents)] ?? [0];
  const seats = [front(0)];
  if (opponents > 5) seats.push(front(-134));
  seats.push(...row.map(top));
  if (opponents > 5) seats.push(front(134));
  return seats;
};
