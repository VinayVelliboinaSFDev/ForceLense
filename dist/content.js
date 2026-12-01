(function(){"use strict";function _(t){try{const e=new URL(t),i=/\/lightning\/r\/([^/]+)\/([a-zA-Z0-9]{15,18})(?:\/(?:view|edit|related.*))?/,a=e.pathname.match(i);if(a)return{objectApiName:decodeURIComponent(a[1]),recordId:a[2],url:t};const s=/^\/([a-zA-Z0-9]{15,18})(?:[/?#]|$)/,p=e.pathname.match(s);return p?{objectApiName:"Unknown (Classic URL)",recordId:p[1],url:t}:null}catch{return null}}function L(){try{const t=document.querySelector("h1.slds-page-header__title span")||document.querySelector("h1.slds-page-header__title")||document.querySelector("records-entity-label");if(t&&t.textContent){const e=t.textContent.trim();if(e.length>0&&e.length<120)return e}if(document.title){const e=document.title.replace(/\s*\|\s*Salesforce.*$/i,"").replace(/\s*-\s*Salesforce.*$/i,"").trim();if(e.length>0&&e.length<120)return e}}catch{}}function C(){var t,e,i,a;try{const s=(l,n=document)=>{let c=[];try{c=Array.from(n.querySelectorAll(l))}catch{}try{const r=document.createTreeWalker(n,NodeFilter.SHOW_ELEMENT,null);let d;for(;d=r.nextNode();){const f=d;f&&f.shadowRoot&&(c=c.concat(s(l,f.shadowRoot)))}}catch{}return c},p=s('[data-field-name="RecordType"], [data-field="RecordTypeId"], [data-target-selection-name*="RecordType"], [records-highlights-details-item]');for(const l of p){const n=((t=l.textContent)==null?void 0:t.trim())||"";if(/record\s*type/i.test(n)||l.getAttribute("data-field-name")==="RecordType"||(e=l.getAttribute("data-target-selection-name"))!=null&&e.includes("RecordType")){const r=((i=(l.querySelector('lightning-formatted-text, slot[name="outputField"], .slds-truncate, a, p')||l).textContent)==null?void 0:i.trim())||"";if(r&&!/record\s*type/i.test(r)&&r.length<80)return r}}const u=s("span.test-id__field-label, span.slds-form-element__label, dt.slds-item__label, p.slds-text-title, label, .slds-form-element__label");for(const l of u){const n=((a=l.textContent)==null?void 0:a.trim())||"";if(/record\s*type/i.test(n)){const c=l.closest("records-highlights-details-item, .slds-form-element, .slds-item, records-record-layout-item, lightning-primitive-cell-factory");if(c){const r=c.querySelector('slot[name="outputField"], .slds-form-element__control, .slds-item__detail, .slds-truncate, lightning-formatted-text, a, span');if(r&&r.textContent){const d=r.textContent.trim();if(d&&!/record\s*type/i.test(d)&&d.length<80)return d}}}}}catch{}}const R="forcelens-floating-host",b="fl_floating_btn_top",x=220,T=128,N=20,D=4;function m(t,e,i=T,a=N){const s=Math.max(a,e-i-a);return Number.isFinite(t)?Math.min(Math.max(t,a),s):Math.min(x,s)}function H(t){const e=(t||"").toLowerCase();return e.includes("salesforce.com")||e.includes("force.com")||e.includes("cloudforce.com")}async function M(t){var e;try{if(typeof chrome<"u"&&((e=chrome.storage)!=null&&e.local)){const i=await chrome.storage.local.get([b]);if(typeof i[b]=="number")return m(i[b],t)}}catch{}return m(x,t)}async function O(t){var e;try{typeof chrome<"u"&&((e=chrome.storage)!=null&&e.local)&&await chrome.storage.local.set({[b]:Math.round(t)})}catch{}}function I(){if(typeof document>"u"||!H(window.location.hostname))return null;const t=document.getElementById(R);if(t)return t.__flToggle?{toggleDrawer:t.__flToggle}:null;const e=document.createElement("div");e.id=R,e.style.cssText="all: initial; position: fixed; z-index: 2147483647; pointer-events: none;";const i=e.attachShadow({mode:"open"}),a=document.createElement("style");a.textContent=`
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    #fl-edge-tab {
      position: fixed;
      right: 0;
      top: ${x}px;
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
  `;const s=document.createElement("div");s.id="fl-backdrop";const p=document.createElement("aside");p.id="fl-hover-drawer",p.setAttribute("aria-label","ForceLens Quick Hub");const u=document.createElement("iframe");u.id="fl-hub-iframe",u.title="ForceLens Hub";let l=!1;p.appendChild(u);const n=document.createElement("button");n.id="fl-edge-tab",n.type="button",n.title="ForceLens — Click to open panel, drag vertically along right edge",n.innerHTML=`
    <div class="fl-grip" aria-hidden="true"><span></span><span></span><span></span></div>
    <svg width="18" height="18" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <line x1="64" y1="64" x2="80" y2="80" stroke="#E0F2FE" stroke-width="10" stroke-linecap="round" />
      <circle cx="45" cy="45" r="28" fill="#0F172A" fill-opacity="0.55" stroke="#F8FAFC" stroke-width="8" />
      <polygon points="48.5,28 34,46.5 44,46.5 40,62 56,43.5 46,43.5" fill="#FBBF24" />
    </svg>
    <span class="fl-label">ForceLens</span>
  `,i.appendChild(a),i.appendChild(s),i.appendChild(p),i.appendChild(n);let c=!1,r=m(x,window.innerHeight);n.style.top=`${r}px`,M(window.innerHeight).then(o=>{r=o,n.style.top=`${r}px`});const d=o=>{var h;if(c=o,c){!l&&typeof chrome<"u"&&((h=chrome.runtime)!=null&&h.getURL)&&(u.src=chrome.runtime.getURL("hub.html"),l=!0),s.classList.add("visible"),p.classList.add("visible"),n.classList.add("open");const B=Math.min(420,Math.round(window.innerWidth*.92));n.style.right=`${B}px`}else s.classList.remove("visible"),p.classList.remove("visible"),n.classList.remove("open"),n.style.right="0"},f=o=>{d(typeof o=="boolean"?o:!c)};e.__flToggle=f;let y=!1,v=!1,F=0,A=r;n.addEventListener("pointerdown",o=>{if(o.button===0){y=!0,v=!1,F=o.clientY,A=r,n.classList.add("dragging");try{n.setPointerCapture(o.pointerId)}catch{}}}),n.addEventListener("pointermove",o=>{if(!y)return;const h=o.clientY-F;Math.abs(h)>D&&(v=!0),v&&(r=m(A+h,window.innerHeight,n.offsetHeight||T),n.style.top=`${r}px`)});const z=o=>{if(y){y=!1,n.classList.remove("dragging");try{n.hasPointerCapture(o.pointerId)&&n.releasePointerCapture(o.pointerId)}catch{}v?O(r):f()}};return n.addEventListener("pointerup",z),n.addEventListener("pointercancel",()=>{y=!1,n.classList.remove("dragging")}),s.addEventListener("click",()=>d(!1)),window.addEventListener("resize",()=>{if(r=m(r,window.innerHeight,n.offsetHeight||T),n.style.top=`${r}px`,c){const o=Math.min(420,Math.round(window.innerWidth*.92));n.style.right=`${o}px`}}),window.addEventListener("keydown",o=>{o.key==="Escape"&&c&&d(!1)}),window.addEventListener("message",o=>{if(o.data&&o.data.source==="forcelens-hub"){if(o.data.type==="CLOSE_HUB")d(!1);else if(o.data.type==="REFRESH_CONTEXT")try{chrome.runtime.sendMessage({type:"AUTO_CONNECT_SESSION"})}catch{}}}),(document.documentElement||document.body).appendChild(e),{toggleDrawer:f}}let S="",k="";const w=I();function g(){const t=window.location.href,e=_(t);if(e){const i=L(),a=C(),s={...e,recordName:i,recordTypeName:a};if(t!==S||e.recordId!==k){S=t,k=e.recordId;try{chrome.runtime.sendMessage({type:"RECORD_DETECTED",payload:s})}catch{}}}}g(),window.addEventListener("popstate",()=>{setTimeout(g,200)});const U=history.pushState;history.pushState=function(...t){const e=U.apply(this,t);return setTimeout(g,200),e};const P=history.replaceState;history.replaceState=function(...t){const e=P.apply(this,t);return setTimeout(g,200),e};let E=null;const $=new MutationObserver(()=>{E&&clearTimeout(E),E=setTimeout(()=>{g()},500)});document.body&&$.observe(document.body,{childList:!0,subtree:!0}),chrome.runtime.onMessage.addListener((t,e,i)=>{if((t==null?void 0:t.type)==="GET_RECORD_CONTEXT"){const a=_(window.location.href);return a?(a.recordName=L(),a.recordTypeName=C(),i({success:!0,context:a})):i({success:!1,context:null}),!0}if((t==null?void 0:t.type)==="TOGGLE_HUB_DRAWER")return w==null||w.toggleDrawer(),i({success:!!w}),!0})})();
