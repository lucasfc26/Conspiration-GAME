import { rememberSession } from '../socket/client';
import { usePreferences } from '../stores/preferences';
import { useSession } from '../stores/session';

/** Troca o token da loja pela sessão do jogo e tira o token da barra de endereço. */
export const enterPlatform = async () => {
  const params = new URLSearchParams(location.search);
  const token = params.get('launchToken');
  if (!token) return;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}masel/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const data = await response.json() as { token?: string; nickname?: string };
    if (!response.ok || !data.token || !data.nickname) throw new Error('recusado');
    rememberSession(data.token);
    usePreferences.getState().set({ nickname: data.nickname });
  } catch {
    useSession.getState().notify('Abra o jogo pela MaselCorp Games para entrar com sua conta.', 'erro');
  }
  params.delete('launchToken');
  const query = params.toString();
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
};
