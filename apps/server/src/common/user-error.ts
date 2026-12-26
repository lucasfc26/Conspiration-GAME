/** Erro cuja mensagem pode ser mostrada ao jogador. */
export class UserError extends Error {
  override readonly name = 'UserError';
}
