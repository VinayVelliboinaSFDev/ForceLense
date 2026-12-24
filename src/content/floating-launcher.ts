/**
 * Floating Right-Edge Launcher & Hovering Hub Drawer for Salesforce Pages.
 * Renders inside an isolated Shadow DOM host so Salesforce Lightning styles
 * cannot interfere with the docked button or drawer container.
 */

const HOST_ID = 'forcelens-floating-host';
const STORAGE_KEY_TOP = 'fl_floating_btn_top';
const DEFAULT_TOP_PX = 220;
const BUTTON_HEIGHT_PX = 40;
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
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 36px;
      padding: 0;
      background: #ffffff;
      color: #0176d3;
      border: 1px solid #cbd5e1;
      border-right: none;
      border-radius: 10px 0 0 10px;
      box-shadow: -2px 2px 10px rgba(15, 23, 42, 0.12);
      cursor: grab;
      user-select: none;
      touch-action: none;
      transition: width 150ms ease, background 150ms ease, box-shadow 150ms ease, opacity 150ms ease;
    }

    #fl-edge-tab:hover {
      width: 40px;
      background: #f0f9ff;
      border-color: #7dd3fc;
      box-shadow: -3px 3px 14px rgba(1, 118, 211, 0.22);
    }

    #fl-edge-tab.dragging {
      cursor: grabbing;
      transition: none;
      opacity: 0.92;
    }

    #fl-edge-tab.open {
      background: #f1f5f9;
      border-color: #94a3b8;
    }

    .fl-tab-icon {
      width: 22px;
      height: 22px;
      display: block;
      pointer-events: none;
      border-radius: 5px;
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
  edgeTab.title = 'ForceLens (click to open, drag vertically)';
  edgeTab.setAttribute('aria-label', 'Open ForceLens Quick Hub');

  const iconUrl =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('icons/icon48.png')
      : '';

  if (iconUrl) {
    const img = document.createElement('img');
    img.src = iconUrl;
    img.alt = '';
    img.className = 'fl-tab-icon';
    img.setAttribute('aria-hidden', 'true');
    edgeTab.appendChild(img);
  } else {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('fl-tab-icon');
    const cloud = document.createElementNS(svgNs, 'path');
    cloud.setAttribute(
      'd',
      'M30 68h42a15 15 0 0 0 3-29.7 19 19 0 0 0-35.8-4.8A14 14 0 0 0 30 68Z'
    );
    cloud.setAttribute('fill', '#00A1E0');
    cloud.setAttribute('fill-opacity', '0.2');
    const ring = document.createElementNS(svgNs, 'circle');
    ring.setAttribute('cx', '47');
    ring.setAttribute('cy', '47');
    ring.setAttribute('r', '17');
    ring.setAttribute('fill', '#FFFFFF');
    ring.setAttribute('stroke', '#0176D3');
    ring.setAttribute('stroke-width', '8');
    const handle = document.createElementNS(svgNs, 'line');
    handle.setAttribute('x1', '60');
    handle.setAttribute('y1', '60');
    handle.setAttribute('x2', '74');
    handle.setAttribute('y2', '74');
    handle.setAttribute('stroke', '#0176D3');
    handle.setAttribute('stroke-width', '8');
    handle.setAttribute('stroke-linecap', 'round');
    svg.appendChild(cloud);
    svg.appendChild(ring);
    svg.appendChild(handle);
    edgeTab.appendChild(svg);
  }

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

  const expectedOrigin =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('').slice(0, -1)
      : '';

  window.addEventListener('message', (event: MessageEvent) => {
    if (expectedOrigin && event.origin !== expectedOrigin) {
      return;
    }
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
