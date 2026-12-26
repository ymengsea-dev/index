import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppearanceProvider } from './shared/state/AppearanceProvider.tsx';
import { flushBeforeQuit } from './shared/utils/lifecycle.ts';
import { SettingsProvider } from './shared/state/SettingsProvider.tsx';
import { VaultProvider } from './shared/state/VaultProvider.tsx';
import { AppShell } from './app/AppShell.tsx';
import { onQuitRequested, quitApp } from './features/workspace/api.ts';
import { ViewsProvider } from './features/database/state/ViewsProvider.tsx';

// Closing the window or pressing ⌘Q waits for open notes to save (E-5).
void onQuitRequested(() => {
  void flushBeforeQuit().then(() => quitApp());
});

const container = document.getElementById('root');
if (container === null) throw new Error('Missing #root element in index.html');

createRoot(container).render(
  <StrictMode>
    <VaultProvider>
      <SettingsProvider>
        <AppearanceProvider>
          <ViewsProvider>
            <AppShell />
          </ViewsProvider>
        </AppearanceProvider>
      </SettingsProvider>
    </VaultProvider>
  </StrictMode>,
);
