(function(){"use strict";function R(t){try{const e=new URL(t),r=/\/lightning\/r\/([^/]+)\/([a-zA-Z0-9]{15,18})(?:\/(?:view|edit|related.*))?/,i=e.pathname.match(r);if(i)return{objectApiName:decodeURIComponent(i[1]),recordId:i[2],url:t};const a=/^\/([a-zA-Z0-9]{15,18})(?:[/?#]|$)/,u=e.pathname.match(a);return u?{objectApiName:"Unknown (Classic URL)",recordId:u[1],url:t}:null}catch{return null}}function S(){try{const t=document.querySelector("h1.slds-page-header__title span")||document.querySelector("h1.slds-page-header__title")||document.querySelector("records-entity-label");if(t&&t.textContent){const e=t.textContent.trim();if(e.length>0&&e.length<120)return e}if(document.title){const e=document.title.replace(/\s*\|\s*Salesforce.*$/i,"").replace(/\s*-\s*Salesforce.*$/i,"").trim();if(e.length>0&&e.length<120)return e}}catch{}}function k(){var t,e,r,i;try{const a=(d,o=document)=>{let f=[];try{f=Array.from(o.querySelectorAll(d))}catch{}try{const c=document.createTreeWalker(o,NodeFilter.SHOW_ELEMENT,null);let s;for(;s=c.nextNode();){const p=s;p&&p.shadowRoot&&(f=f.concat(a(d,p.shadowRoot)))}}catch{}return f},u=a('[data-field-name="RecordType"], [data-field="RecordTypeId"], [data-target-selection-name*="RecordType"], [records-highlights-details-item]');for(const d of u){const o=((t=d.textContent)==null?void 0:t.trim())||"";if(/record\s*type/i.test(o)||d.getAttribute("data-field-name")==="RecordType"||(e=d.getAttribute("data-target-selection-name"))!=null&&e.includes("RecordType")){const c=((r=(d.querySelector('lightning-formatted-text, slot[name="outputField"], .slds-truncate, a, p')||d).textContent)==null?void 0:r.trim())||"";if(c&&!/record\s*type/i.test(c)&&c.length<80)return c}}const b=a("span.test-id__field-label, span.slds-form-element__label, dt.slds-item__label, p.slds-text-title, label, .slds-form-element__label");for(const d of b){const o=((i=d.textContent)==null?void 0:i.trim())||"";if(/record\s*type/i.test(o)){const f=d.closest("records-highlights-details-item, .slds-form-element, .slds-item, records-record-layout-item, lightning-primitive-cell-factory");if(f){const c=f.querySelector('slot[name="outputField"], .slds-form-element__control, .slds-item__detail, .slds-truncate, lightning-formatted-text, a, span');if(c&&c.textContent){const s=c.textContent.trim();if(s&&!/record\s*type/i.test(s)&&s.length<80)return s}}}}}catch{}}const N="forcelens-floating-host",v="fl_floating_btn_top",E=220,A=40,P=20,$=4;function y(t,e,r=A,i=P){const a=Math.max(i,e-r-i);return Number.isFinite(t)?Math.min(Math.max(t,i),a):Math.min(E,a)}function z(t){const e=(t||"").toLowerCase();return e.includes("salesforce.com")||e.includes("force.com")||e.includes("cloudforce.com")}async function X(t){var e;try{if(typeof chrome<"u"&&((e=chrome.storage)!=null&&e.local)){const r=await chrome.storage.local.get([v]);if(typeof r[v]=="number")return y(r[v],t)}}catch{}return y(E,t)}async function q(t){var e;try{typeof chrome<"u"&&((e=chrome.storage)!=null&&e.local)&&await chrome.storage.local.set({[v]:Math.round(t)})}catch{}}function G(){var M,I;if(typeof document>"u"||!z(window.location.hostname))return null;const t=document.getElementById(N);if(t)return t.__flToggle?{toggleDrawer:t.__flToggle}:null;const e=document.createElement("div");e.id=N,e.style.cssText="all: initial; position: fixed; z-index: 2147483647; pointer-events: none;";const r=e.attachShadow({mode:"open"}),i=document.createElement("style");i.textContent=`
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    #fl-edge-tab {
      position: fixed;
      right: 0;
      top: ${E}px;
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
  `;const a=document.createElement("div");a.id="fl-backdrop";const u=document.createElement("aside");u.id="fl-hover-drawer",u.setAttribute("aria-label","ForceLens Quick Hub");const b=document.createElement("iframe");b.id="fl-hub-iframe",b.title="ForceLens Hub";let d=!1;u.appendChild(b);const o=document.createElement("button");o.id="fl-edge-tab",o.type="button",o.title="ForceLens (click to open, drag vertically)",o.setAttribute("aria-label","Open ForceLens Quick Hub");const f=typeof chrome<"u"&&((M=chrome.runtime)!=null&&M.getURL)?chrome.runtime.getURL("icons/icon48.png"):"";if(f){const n=document.createElement("img");n.src=f,n.alt="",n.className="fl-tab-icon",n.setAttribute("aria-hidden","true"),o.appendChild(n)}else{const n="http://www.w3.org/2000/svg",l=document.createElementNS(n,"svg");l.setAttribute("viewBox","0 0 100 100"),l.setAttribute("fill","none"),l.setAttribute("aria-hidden","true"),l.classList.add("fl-tab-icon");const g=document.createElementNS(n,"path");g.setAttribute("d","M30 68h42a15 15 0 0 0 3-29.7 19 19 0 0 0-35.8-4.8A14 14 0 0 0 30 68Z"),g.setAttribute("fill","#00A1E0"),g.setAttribute("fill-opacity","0.2");const h=document.createElementNS(n,"circle");h.setAttribute("cx","47"),h.setAttribute("cy","47"),h.setAttribute("r","17"),h.setAttribute("fill","#FFFFFF"),h.setAttribute("stroke","#0176D3"),h.setAttribute("stroke-width","8");const m=document.createElementNS(n,"line");m.setAttribute("x1","60"),m.setAttribute("y1","60"),m.setAttribute("x2","74"),m.setAttribute("y2","74"),m.setAttribute("stroke","#0176D3"),m.setAttribute("stroke-width","8"),m.setAttribute("stroke-linecap","round"),l.appendChild(g),l.appendChild(h),l.appendChild(m),o.appendChild(l)}r.appendChild(i),r.appendChild(a),r.appendChild(u),r.appendChild(o);let c=!1,s=y(E,window.innerHeight);o.style.top=`${s}px`,X(window.innerHeight).then(n=>{s=n,o.style.top=`${s}px`});const p=n=>{var l;if(c=n,c){!d&&typeof chrome<"u"&&((l=chrome.runtime)!=null&&l.getURL)&&(b.src=chrome.runtime.getURL("hub.html"),d=!0),a.classList.add("visible"),u.classList.add("visible"),o.classList.add("open");const g=Math.min(420,Math.round(window.innerWidth*.92));o.style.right=`${g}px`}else a.classList.remove("visible"),u.classList.remove("visible"),o.classList.remove("open"),o.style.right="0"},C=n=>{p(typeof n=="boolean"?n:!c)};e.__flToggle=C;let w=!1,_=!1,O=0,U=s;o.addEventListener("pointerdown",n=>{if(n.button===0){w=!0,_=!1,O=n.clientY,U=s,o.classList.add("dragging");try{o.setPointerCapture(n.pointerId)}catch{}}}),o.addEventListener("pointermove",n=>{if(!w)return;const l=n.clientY-O;Math.abs(l)>$&&(_=!0),_&&(s=y(U+l,window.innerHeight,o.offsetHeight||A),o.style.top=`${s}px`)});const j=n=>{if(w){w=!1,o.classList.remove("dragging");try{o.hasPointerCapture(n.pointerId)&&o.releasePointerCapture(n.pointerId)}catch{}_?q(s):C()}};o.addEventListener("pointerup",j),o.addEventListener("pointercancel",()=>{w=!1,o.classList.remove("dragging")}),a.addEventListener("click",()=>p(!1)),window.addEventListener("resize",()=>{if(s=y(s,window.innerHeight,o.offsetHeight||A),o.style.top=`${s}px`,c){const n=Math.min(420,Math.round(window.innerWidth*.92));o.style.right=`${n}px`}}),window.addEventListener("keydown",n=>{n.key==="Escape"&&c&&p(!1)});const H=typeof chrome<"u"&&((I=chrome.runtime)!=null&&I.getURL)?chrome.runtime.getURL("").slice(0,-1):"";return window.addEventListener("message",n=>{if(!(H&&n.origin!==H)&&n.data&&n.data.source==="forcelens-hub"){if(n.data.type==="CLOSE_HUB")p(!1);else if(n.data.type==="REFRESH_CONTEXT")try{chrome.runtime.sendMessage({type:"AUTO_CONNECT_SESSION"})}catch{}}}),(document.documentElement||document.body).appendChild(e),{toggleDrawer:C}}let F="",D="";const T=G();function x(){const t=window.location.href,e=R(t);if(e){const r=S(),i=k(),a={...e,recordName:r,recordTypeName:i};if(t!==F||e.recordId!==D){F=t,D=e.recordId;try{chrome.runtime.sendMessage({type:"RECORD_DETECTED",payload:a})}catch{}}}}x(),window.addEventListener("popstate",()=>{setTimeout(x,200)});const W=history.pushState;history.pushState=function(...t){const e=W.apply(this,t);return setTimeout(x,200),e};const B=history.replaceState;history.replaceState=function(...t){const e=B.apply(this,t);return setTimeout(x,200),e};let L=null;const Y=new MutationObserver(()=>{L&&clearTimeout(L),L=setTimeout(()=>{x()},500)});document.body&&Y.observe(document.body,{childList:!0,subtree:!0}),chrome.runtime.onMessage.addListener((t,e,r)=>{if((t==null?void 0:t.type)==="GET_RECORD_CONTEXT"){const i=R(window.location.href);return i?(i.recordName=S(),i.recordTypeName=k(),r({success:!0,context:i})):r({success:!1,context:null}),!0}if((t==null?void 0:t.type)==="TOGGLE_HUB_DRAWER")return T==null||T.toggleDrawer(),r({success:!!T}),!0})})();
