import { Component, type ReactNode } from 'react';
import { S } from '../i18n';
import { Button } from './ui';

/** Se a interface falhar, a pessoa vê como voltar à partida em vez de uma tela vazia. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="absolute inset-0 grid place-items-center" data-alvo role="alert">
        <div className="painel text-center"><h1 className="font-titulo text-4xl text-ouro">{S.crash.title}</h1><p className="my-3 text-lg">{S.crash.text}</p><Button tone="ouro" className="text-xl" onClick={() => location.reload()}>{S.crash.reload}</Button></div>
      </div>
    );
  }
}
