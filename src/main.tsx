import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary';
import {StartupErrorNotice} from './components/StartupErrorNotice';
import {hasWebGl2} from './platform/webglSupport';
import {fetchInWorker} from './sim/fileFetcher';
import FileFetcher from './sim/fileFetcher.worker?worker&inline'; // inline: a file of its own would cost one more way there and back
import './index.css';

const root = createRoot(document.getElementById('root')!);

if (hasWebGl2()) {
  fetchInWorker(() => new FileFetcher()).then(() =>
    root.render(
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    )
  );
} else {
  root.render(<StartupErrorNotice kind="no-webgl" />);
}
