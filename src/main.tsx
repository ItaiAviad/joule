import { startShortcut } from './boot';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, loadForShortcut } from './App';
import { installNumberFieldSelect } from './components/ui/inputSelect';
import { installTapRescue } from './components/ui/tapRescue';
import { useAppStore } from './store/useAppStore';
import { startQuietWork } from './store/quietWork';
import { keepWidgetCurrent } from './store/widget';
import { setUpOffline } from './offline';
import './index.css';

// Start IndexedDB hydration immediately in parallel with React mount
void useAppStore.getState().hydrate();

installNumberFieldSelect();
installTapRescue();
setUpOffline();
startQuietWork();
keepWidgetCurrent();

// The sheet of a shortcut is part of the first picture
void loadForShortcut(startShortcut).finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
);
