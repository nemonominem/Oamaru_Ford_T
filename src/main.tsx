import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary';
import {StartupErrorNotice} from './components/StartupErrorNotice';
import {hasWebGl2} from './platform/webglSupport';
import './index.css';

const root = createRoot(document.getElementById('root')!);

if (hasWebGl2()) {
  root.render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
} else {
  root.render(<StartupErrorNotice kind="no-webgl" />);
}
