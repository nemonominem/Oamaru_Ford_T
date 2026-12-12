/**
 * Last-resort boundary around <App />. Without it, any error thrown while the
 * game mounts (for example the WebGL context failing after the up-front check
 * passed) unmounts the whole React tree and leaves an empty page.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { StartupErrorNotice } from './StartupErrorNotice';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Oamaru 1914] startup error', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const isWebGl = /webgl/i.test(error.message);
    return <StartupErrorNotice kind={isWebGl ? 'no-webgl' : 'crash'} detail={error.message} />;
  }
}
