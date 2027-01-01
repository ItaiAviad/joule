import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installNumberFieldSelect } from './components/ui/inputSelect';
import { installTapRescue } from './components/ui/tapRescue';
import { useAppStore } from './store/useAppStore';
import { setUpOffline } from './offline';
import './index.css';

// Start IndexedDB hydration immediately in parallel with React mount
void useAppStore.getState().hydrate();

installNumberFieldSelect();
installTapRescue();
setUpOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
