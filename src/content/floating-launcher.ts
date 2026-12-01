/**
 * Floating Right-Edge Launcher & Hovering Hub Drawer for Salesforce Pages.
 * Renders inside an isolated Shadow DOM host so Salesforce Lightning styles
 * cannot interfere with the docked button or drawer container.
 */

const HOST_ID = 'forcelens-floating-host';
const STORAGE_KEY_TOP = 'fl_floating_btn_top';
const DEFAULT_TOP_PX = 220;
const BUTTON_HEIGHT_PX = 128;
const SAFE_MARGIN_PX = 20;
const DRAG_THRESHOLD_PX = 4;

/**
 * Clamps vertical position so the right-edge button stays strictly within the viewport.
 */
export function clampLauncherTop(
  topPx: number,
  viewportHeight: number,
  buttonHeight = BUTTON_HEIGHT_PX,
  margin = SAFE_MARGIN_PX
): number {
  const maxTop = Math.max(margin, viewportHeight - buttonHeight - margin);
  if (!Number.isFinite(topPx)) return Math.min(DEFAULT_TOP_PX, maxTop);
  return Math.min(Math.max(topPx, margin), maxTop);
}

/**
 * Checks whether the current hostname belongs to a supported Salesforce domain.
 */
export function isSalesforceHostname(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  return (
    host.includes('salesforce.com') ||
    host.includes('force.com') ||
    host.includes('cloudforce.com')
  );
}

async function loadSavedTop(viewportHeight: number): Promise<number> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get([STORAGE_KEY_TOP]);
      if (typeof res[STORAGE_KEY_TOP] === 'number') {
        return clampLauncherTop(res[STORAGE_KEY_TOP], viewportHeight);
      }
    }
  } catch {
    // Fallback to default
  }
  return clampLauncherTop(DEFAULT_TOP_PX, viewportHeight);
}

async function saveTop(topPx: number): Promise<void> {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [STORAGE_KEY_TOP]: Math.round(topPx) });
    }
  } catch {
    // Ignore storage write failure if context invalidated
  }
}

export function initFloatingLauncher(): { toggleDrawer: (forceOpen?: boolean) => void } | null {
  if (typeof document === 'undefined' || !isSalesforceHostname(window.location.hostname)) {
    return null;
  }

  const existing = document.getElementById(HOST_ID) as (HTMLElement & { __flToggle?: (open?: boolean) => void }) | null;
  if (existing) {
    return existing.__flToggle ? { toggleDrawer: existing.__flToggle } : null;
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; pointer-events: none;';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    #fl-edge-tab {
      position: fixed;
      right: 0;
      top: ${DEFAULT_TOP_PX}px;
      z-index: 2147483647;
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 34px;
      padding: 10px 4px;
      background: linear-gradient(180deg, #1d4ed8 0%, #2563eb 55%, #4338ca 100%);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-right: none;
      border-radius: 10px 0 0 10px;
      box-shadow: -3px 4px 16px rgba(15, 23, 42, 0.28);
      cursor: grab;
      user-select: none;
      touch-action: none;
      transition: width 150ms ease, box-shadow 150ms ease, opacity 150ms ease;
    }

    #fl-edge-tab:hover {
      width: 40px;
      box-shadow: -5px 6px 22px rgba(37, 99, 235, 0.42);
    }

    #fl-edge-tab.dragging {
      cursor: grabbing;
      transition: none;
      opacity: 0.92;
    }

    #fl-edge-tab.open {
      background: linear-gradient(180deg, #0f172a 0%, #1e293b 100%);
    }

    .fl-grip {
      display: flex;
      gap: 2px;
      opacity: 0.65;
    }

    .fl-grip span {
      width: 3px;
      height: 3px;
      border-radius: 9999px;
      background: #ffffff;
      display: block;
    }

    .fl-label {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      line-height: 1;
      white-space: nowrap;
    }

    #fl-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.18);
      backdrop-filter: blur(1px);
      z-index: 2147483645;
      pointer-events: auto;
      opacity: 0;
      visibility: hidden;
      transition: opacity 180ms ease, visibility 180ms ease;
    }

    #fl-backdrop.visible {
      opacity: 1;
      visibility: visible;
    }

    #fl-hover-drawer {
      position: fixed;
      top: 0;
      right: 0;
      height: 100vh;
      width: 420px;
      max-width: 92vw;
      z-index: 2147483646;
      pointer-events: auto;
      background: #f8fafc;
      border-left: 1px solid #cbd5e1;
      box-shadow: -10px 0 36px rgba(15, 23, 42, 0.25);
      transform: translateX(104%);
      transition: transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    #fl-hover-drawer.visible {
      transform: translateX(0);
    }

    #fl-hub-iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
      background: #f1f5f9;
    }
  `;

  const backdrop = document.createElement('div');
  backdrop.id = 'fl-backdrop';

  const drawer = document.createElement('aside');
  drawer.id = 'fl-hover-drawer';
  drawer.setAttribute('aria-label', 'ForceLens Quick Hub');

  const iframe = document.createElement('iframe');
  iframe.id = 'fl-hub-iframe';
  iframe.title = 'ForceLens Hub';
  // Defer setting src until first open so Salesforce page load stays zero-overhead
  let iframeLoaded = false;

  drawer.appendChild(iframe);

  const edgeTab = document.createElement('button');
  edgeTab.id = 'fl-edge-tab';
  edgeTab.type = 'button';
  edgeTab.title = 'ForceLens — Click to open panel, drag vertically along right edge';
  edgeTab.innerHTML = `
    <div class="fl-grip" aria-hidden="true"><span></span><span></span><span></span></div>
    <svg width="18" height="18" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <line x1="64" y1="64" x2="80" y2="80" stroke="#E0F2FE" stroke-width="10" stroke-linecap="round" />
      <circle cx="45" cy="45" r="28" fill="#0F172A" fill-opacity="0.55" stroke="#F8FAFC" stroke-width="8" />
      <polygon points="48.5,28 34,46.5 44,46.5 40,62 56,43.5 46,43.5" fill="#FBBF24" />
    </svg>
    <span class="fl-label">ForceLens</span>
  `;

  shadow.appendChild(style);
  shadow.appendChild(backdrop);
  shadow.appendChild(drawer);
  shadow.appendChild(edgeTab);

  let isOpen = false;
  let currentTop = clampLauncherTop(DEFAULT_TOP_PX, window.innerHeight);
  edgeTab.style.top = `${currentTop}px`;

  loadSavedTop(window.innerHeight).then((saved) => {
    currentTop = saved;
    edgeTab.style.top = `${currentTop}px`;
  });

  const setDrawerOpen = (nextOpen: boolean) => {
    isOpen = nextOpen;
    if (isOpen) {
      if (!iframeLoaded && typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
        iframe.src = chrome.runtime.getURL('hub.html');
        iframeLoaded = true;
      }
      backdrop.classList.add('visible');
      drawer.classList.add('visible');
      edgeTab.classList.add('open');
      const drawerWidth = Math.min(420, Math.round(window.innerWidth * 0.92));
      edgeTab.style.right = `${drawerWidth}px`;
    } else {
      backdrop.classList.remove('visible');
      drawer.classList.remove('visible');
      edgeTab.classList.remove('open');
      edgeTab.style.right = '0';
    }
  };

  const toggleDrawer = (forceOpen?: boolean) => {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !isOpen;
    setDrawerOpen(next);
  };

  (host as HTMLElement & { __flToggle?: (open?: boolean) => void }).__flToggle = toggleDrawer;

  // Vertical-only drag constrained to the right edge
  let isPointerDown = false;
  let didDrag = false;
  let startClientY = 0;
  let startTop = currentTop;

  edgeTab.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    isPointerDown = true;
    didDrag = false;
    startClientY = e.clientY;
    startTop = currentTop;
    edgeTab.classList.add('dragging');
    try {
      edgeTab.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }
  });

  edgeTab.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isPointerDown) return;
    const deltaY = e.clientY - startClientY;
    if (Math.abs(deltaY) > DRAG_THRESHOLD_PX) {
      didDrag = true;
    }
    if (didDrag) {
      currentTop = clampLauncherTop(startTop + deltaY, window.innerHeight, edgeTab.offsetHeight || BUTTON_HEIGHT_PX);
      edgeTab.style.top = `${currentTop}px`;
    }
  });

  const finishDrag = (e: PointerEvent) => {
    if (!isPointerDown) return;
    isPointerDown = false;
    edgeTab.classList.remove('dragging');
    try {
      if (edgeTab.hasPointerCapture(e.pointerId)) {
        edgeTab.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    if (didDrag) {
      saveTop(currentTop);
    } else {
      toggleDrawer();
    }
  };

  edgeTab.addEventListener('pointerup', finishDrag);
  edgeTab.addEventListener('pointercancel', () => {
    isPointerDown = false;
    edgeTab.classList.remove('dragging');
  });

  backdrop.addEventListener('click', () => setDrawerOpen(false));

  window.addEventListener('resize', () => {
    currentTop = clampLauncherTop(currentTop, window.innerHeight, edgeTab.offsetHeight || BUTTON_HEIGHT_PX);
    edgeTab.style.top = `${currentTop}px`;
    if (isOpen) {
      const drawerWidth = Math.min(420, Math.round(window.innerWidth * 0.92));
      edgeTab.style.right = `${drawerWidth}px`;
    }
  });

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen) {
      setDrawerOpen(false);
    }
  });

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.data && event.data.source === 'forcelens-hub') {
      if (event.data.type === 'CLOSE_HUB') {
        setDrawerOpen(false);
      } else if (event.data.type === 'REFRESH_CONTEXT') {
        try {
          chrome.runtime.sendMessage({ type: 'AUTO_CONNECT_SESSION' });
        } catch {
          // Ignore
        }
      }
    }
  });

  const mountTarget = document.documentElement || document.body;
  mountTarget.appendChild(host);

  return { toggleDrawer };
}
