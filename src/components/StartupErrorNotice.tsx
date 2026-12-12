/**
 * Full-page notice shown instead of the game when it cannot start: either no
 * WebGL 2 at all, or an error thrown while mounting (caught by
 * AppErrorBoundary). Plain markup and inline styles only, so it renders even
 * when the 3D stack is what failed.
 */
import type { CSSProperties } from 'react';

export type StartupErrorKind = 'no-webgl' | 'crash';

const page: CSSProperties = {
  position: 'fixed',
  inset: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 24,
  background: '#141311',
  color: '#F4EFE6',
  fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
  userSelect: 'text',
};

const card: CSSProperties = {
  maxWidth: 520,
  lineHeight: 1.5,
};

const title: CSSProperties = {
  fontFamily: '"Playfair Display", Georgia, serif',
  fontSize: 28,
  margin: '0 0 12px',
};

const detailStyle: CSSProperties = {
  marginTop: 16,
  fontFamily: '"JetBrains Mono", monospace',
  fontSize: 12,
  opacity: 0.7,
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
};

const button: CSSProperties = {
  marginTop: 20,
  minHeight: 44,
  padding: '0 20px',
  borderRadius: 8,
  border: '1px solid #F4EFE6',
  background: 'transparent',
  color: '#F4EFE6',
  fontSize: 16,
  cursor: 'pointer',
};

export function StartupErrorNotice({ kind, detail }: { kind: StartupErrorKind; detail?: string }) {
  return (
    <div style={page} role="alert" data-testid="startup-error" data-kind={kind}>
      <div style={card}>
        <h1 style={title}>Oamaru 1914 can&rsquo;t start here</h1>
        {kind === 'no-webgl' ? (
          <>
            <p style={{ margin: 0 }}>
              This browser did not give the game 3D graphics (WebGL 2), so the town cannot be drawn.
            </p>
            <p style={{ margin: '12px 0 0' }}>
              Try an up-to-date Chrome, Edge, Firefox or Safari, and check that hardware acceleration is
              switched on in the browser&rsquo;s settings. Some work computers and remote browsers turn
              WebGL off.
            </p>
          </>
        ) : (
          <>
            <p style={{ margin: 0 }}>Something went wrong while the game was starting.</p>
            <p style={{ margin: '12px 0 0' }}>Reloading the page usually fixes it. If it keeps happening, please report the message below.</p>
          </>
        )}
        <button type="button" style={button} onClick={() => window.location.reload()}>
          Reload
        </button>
        {detail ? <div style={detailStyle}>{detail}</div> : null}
      </div>
    </div>
  );
}
