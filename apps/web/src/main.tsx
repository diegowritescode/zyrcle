import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import '@fontsource-variable/instrument-sans'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import { RELEASE, SENTRY_DSN } from './lib/config'

if (SENTRY_DSN) void import('./lib/errorReports').then((m) => m.startErrorReports(SENTRY_DSN, RELEASE));

createRoot(document.getElementById("root")!).render(<App />);
