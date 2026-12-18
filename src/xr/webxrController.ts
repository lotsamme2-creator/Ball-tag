import * as THREE from 'three';

export type WebXRButtonState =
  | 'checking'
  | 'ready'
  | 'starting'
  | 'presenting'
  | 'unsupported'
  | 'unavailable'
  | 'blocked_iframe'
  | 'insecure'
  | 'error';

export interface WebXRStatus {
  state: WebXRButtonState;
  label: string;
  message: string;
  canClick: boolean;
  openInNewTabUrl?: string;
}

const SESSION_FEATURE_SETS: XRSessionInit[] = [
  { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] },
  { optionalFeatures: ['local-floor'] },
  {},
];

function isPermissionsPolicyError(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    name === 'SecurityError' ||
    /permissions policy|feature policy|disallowed|xr-spatial-tracking/i.test(msg)
  );
}

function isInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export class WebXRController {
  private renderer: THREE.WebGLRenderer;
  private onStatusChange: (status: WebXRStatus) => void;
  private activeSession: XRSession | null = null;
  private currentState: WebXRButtonState = 'checking';
  private featureSetIndex = 0;
  private disposed = false;

  private boundDeviceChange = () => {
    if (this.currentState !== 'starting' && this.currentState !== 'presenting') {
      void this.refreshSupport();
    }
  };

  private boundVisibilityChange = () => {
    if (
      !document.hidden &&
      this.currentState !== 'starting' &&
      this.currentState !== 'presenting'
    ) {
      void this.refreshSupport();
    }
  };

  private boundSessionStart = () => {
    this.emit({
      state: 'presenting',
      label: 'EXIT VR',
      message: '',
      canClick: true,
    });
  };

  private boundSessionEnd = () => {
    this.activeSession = null;
    void this.refreshSupport();
  };

  constructor(
    renderer: THREE.WebGLRenderer,
    onStatusChange: (status: WebXRStatus) => void,
  ) {
    this.renderer = renderer;
    this.onStatusChange = onStatusChange;

    this.renderer.xr.addEventListener('sessionstart', this.boundSessionStart);
    this.renderer.xr.addEventListener('sessionend', this.boundSessionEnd);

    try {
      if (typeof navigator !== 'undefined' && navigator.xr?.addEventListener) {
        navigator.xr.addEventListener('devicechange', this.boundDeviceChange);
      }
    } catch {
      // Ignore if XR event registration is restricted by permissions policy
    }
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    void this.refreshSupport();
  }

  private emit(status: WebXRStatus) {
    if (this.disposed) return;
    this.currentState = status.state;
    this.onStatusChange(status);
  }

  public async refreshSupport(): Promise<void> {
    if (this.disposed) return;
    if (this.activeSession || this.renderer.xr.isPresenting) {
      this.emit({
        state: 'presenting',
        label: 'EXIT VR',
        message: '',
        canClick: true,
      });
      return;
    }

    if (!window.isSecureContext) {
      this.emit({
        state: 'insecure',
        label: 'VR NEEDS HTTPS',
        message:
          'WebXR requires HTTPS or localhost. Open this app over a secure HTTPS URL.',
        canClick: false,
      });
      return;
    }

    if (typeof navigator === 'undefined' || !('xr' in navigator) || !navigator.xr) {
      if (isInIframe()) {
        this.emit({
          state: 'blocked_iframe',
          label: 'OPEN IN NEW TAB FOR VR',
          message:
            'WebXR is unavailable inside this embedded preview. Open in a standalone browser tab on your headset or VR browser.',
          canClick: true,
          openInNewTabUrl: window.location.href,
        });
      } else {
        this.emit({
          state: 'unavailable',
          label: 'VR NOT AVAILABLE',
          message:
            'This browser does not expose WebXR. On Quest use Meta Quest Browser, or on desktop use Chrome/Edge with a VR runtime.',
          canClick: false,
        });
      }
      return;
    }

    this.emit({
      state: 'checking',
      label: 'CHECKING VR…',
      message: '',
      canClick: false,
    });

    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      if (this.disposed) return;
      if (this.activeSession || this.renderer.xr.isPresenting) return;

      if (!supported) {
        this.emit({
          state: 'unsupported',
          label: 'NO VR HEADSET — RETRY',
          message:
            'No immersive VR headset detected yet. Connect or wake your headset, then tap to retry.',
          canClick: true,
        });
        return;
      }

      try {
        const gl = this.renderer.getContext() as WebGL2RenderingContext & {
          makeXRCompatible?: () => Promise<void>;
        };
        gl?.makeXRCompatible?.()?.catch(() => {});
      } catch {
        // Ignore makeXRCompatible errors
      }

      this.emit({
        state: 'ready',
        label: 'ENTER VR',
        message: '',
        canClick: true,
      });
    } catch (err) {
      if (this.disposed) return;
      if (isPermissionsPolicyError(err) || isInIframe()) {
        this.emit({
          state: 'blocked_iframe',
          label: 'OPEN IN NEW TAB FOR VR',
          message:
            'Embedded preview blocks WebXR spatial tracking. Open in a new tab to enter VR.',
          canClick: true,
          openInNewTabUrl: window.location.href,
        });
        return;
      }

      const msg = err instanceof Error ? err.message : String(err);
      this.emit({
        state: 'error',
        label: 'VR CHECK FAILED — RETRY',
        message: `WebXR check failed: ${msg}`,
        canClick: true,
      });
    }
  }

  /**
   * Must be invoked directly from a user click/tap handler so transient user
   * activation is preserved when calling navigator.xr.requestSession().
   */
  public handleButtonClick(): void {
    if (this.disposed) return;

    if (this.activeSession) {
      void this.exitVR();
      return;
    }

    if (this.currentState === 'unsupported' || this.currentState === 'error') {
      void this.refreshSupport();
      return;
    }

    if (this.currentState === 'ready') {
      void this.enterVR();
    }
  }

  private async exitVR(): Promise<void> {
    const session = this.activeSession;
    if (!session) return;
    try {
      await session.end();
    } catch {
      this.activeSession = null;
      void this.refreshSupport();
    }
  }

  private async enterVR(): Promise<void> {
    if (!navigator.xr) return;

    const init =
      SESSION_FEATURE_SETS[
        Math.min(this.featureSetIndex, SESSION_FEATURE_SETS.length - 1)
      ];

    // IMPORTANT: Call requestSession synchronously BEFORE any state updates/awaits
    // that could yield the microtask queue, preserving transient user activation.
    let sessionPromise: Promise<XRSession>;
    try {
      sessionPromise = navigator.xr.requestSession('immersive-vr', init);
    } catch (err) {
      this.handleEnterError(err);
      return;
    }

    this.emit({
      state: 'starting',
      label: 'STARTING VR…',
      message: '',
      canClick: false,
    });

    let session: XRSession | null = null;
    try {
      session = await sessionPromise;
      if (this.disposed) {
        await session.end().catch(() => {});
        return;
      }

      this.activeSession = session;
      session.addEventListener('end', () => {
        if (this.activeSession === session) {
          this.activeSession = null;
        }
        if (!this.disposed) {
          void this.refreshSupport();
        }
      });

      await this.renderer.xr.setSession(session);

      // Reset fallback index on success
      this.featureSetIndex = 0;

      this.emit({
        state: 'presenting',
        label: 'EXIT VR',
        message: '',
        canClick: true,
      });
    } catch (err) {
      // Ensure no zombie session remains open if setSession() failed
      if (session) {
        await session.end().catch(() => {});
      }
      this.activeSession = null;

      // Advance fallback feature set for the next user tap
      if (this.featureSetIndex < SESSION_FEATURE_SETS.length - 1) {
        this.featureSetIndex += 1;
      } else {
        this.featureSetIndex = 0;
      }

      this.handleEnterError(err);
    }
  }

  private handleEnterError(err: unknown) {
    if (this.disposed) return;

    if (isPermissionsPolicyError(err)) {
      this.emit({
        state: 'blocked_iframe',
        label: 'OPEN IN NEW TAB FOR VR',
        message:
          'This embedded frame blocks WebXR. Open in a new tab to enter VR.',
        canClick: true,
        openInNewTabUrl: window.location.href,
      });
      return;
    }

    const msg = err instanceof Error ? err.message : String(err);
    this.emit({
      state: 'ready',
      label: 'ENTER VR',
      message: `Could not start VR (${msg}) — tap Enter VR to retry with fallback features.`,
      canClick: true,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.renderer.xr.removeEventListener('sessionstart', this.boundSessionStart);
    this.renderer.xr.removeEventListener('sessionend', this.boundSessionEnd);

    try {
      if (typeof navigator !== 'undefined' && navigator.xr?.removeEventListener) {
        navigator.xr.removeEventListener('devicechange', this.boundDeviceChange);
      }
    } catch {
      // Ignore cleanup errors in restricted environments
    }
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);

    if (this.activeSession) {
      this.activeSession.end().catch(() => {});
      this.activeSession = null;
    }
  }
}
