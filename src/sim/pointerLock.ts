export async function requestPointerLockSafe(
  el: HTMLElement | null | undefined,
  onRefused?: () => void
): Promise<boolean> {
  if (!el || typeof el.requestPointerLock !== 'function') {
    onRefused?.();
    return false;
  }
  try {
    const res = el.requestPointerLock() as unknown;
    if (res && typeof (res as Promise<unknown>).then === 'function') {
      await (res as Promise<unknown>);
    }
    const locked = typeof document !== 'undefined' && document.pointerLockElement === el;
    if (!locked) {
      onRefused?.();
    }
    return locked;
  } catch {
    onRefused?.();
    return false;
  }
}

export async function exitPointerLockSafe(): Promise<void> {
  if (typeof document === 'undefined' || typeof document.exitPointerLock !== 'function') return;
  try {
    if (!document.pointerLockElement) return;
    const res = document.exitPointerLock() as unknown;
    if (res && typeof (res as Promise<unknown>).then === 'function') {
      await (res as Promise<unknown>);
    }
  } catch {
    // ignore pointer lock exit errors
  }
}
