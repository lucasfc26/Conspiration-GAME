import { createRoot } from 'react-dom/client';
import '@fontsource/jacquard-24';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import './styles/main.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { mountStage } from './game/stage';
import { audio } from './services/audio';
import { enterPlatform } from './services/masel';
import { connect } from './socket/client';
import { usePreferences } from './stores/preferences';

mountStage(document.getElementById('palco') as HTMLElement);
createRoot(document.getElementById('raiz') as HTMLElement).render(<ErrorBoundary><App /></ErrorBoundary>);
void enterPlatform().finally(() => connect());
// As animações em CSS acompanham a velocidade escolhida para as cenas.
const pace = () => document.documentElement.style.setProperty('--vel', String(usePreferences.getState().speed));
pace();
usePreferences.subscribe(pace);
for (const gesture of ['pointerdown', 'keydown'] as const) window.addEventListener(gesture, audio.unlock);
