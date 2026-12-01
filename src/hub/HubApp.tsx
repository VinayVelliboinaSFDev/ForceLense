import React, { useState, useEffect } from 'react';
import { Header } from '../components/Header';
import { RecordContextCard } from '../components/RecordContextCard';
import { ConnectModal } from '../components/ConnectModal';
import { SettingsModal } from '../components/SettingsModal';
import {
  MOCK_ORG_CONNECTION,
  MOCK_RECORD_CONTEXT,
} from '../components/MockData';
import {
  OrgConnection,
  SalesforceRecordContext,
  OrgType,
  FeatureTabId,
} from '../types';
import { getOrgConnection, disconnectSession } from '../auth/token-store';
import { initiateOAuthFlow } from '../auth/oauth';
import { autoDetectSalesforceSession } from '../auth/salesforce-session';
import {
  ShieldCheck,
  DatabaseZap,
  ArrowUpRight,
  X,
  Building2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

export const HubApp: React.FC = () => {
  const [connection, setConnection] = useState<OrgConnection | null>(null);
  const [recordContext, setRecordContext] = useState<SalesforceRecordContext | null>(null);
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMockMode, setIsMockMode] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadSessionAndContext = async () => {
    setIsRefreshing(true);
    try {
      const autoRes = await autoDetectSalesforceSession();
      if (autoRes) {
        setConnection(autoRes.connection);
      } else {
        const stored = await getOrgConnection();
        if (stored) setConnection(stored);
      }

      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: 'GET_RECORD_CONTEXT' }, (res) => {
          if (res?.context) {
            setRecordContext(res.context);
          }
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadSessionAndContext();

    const messageListener = (msg: { type: string; payload?: SalesforceRecordContext }) => {
      if (msg?.type === 'RECORD_DETECTED' && msg.payload) {
        setRecordContext(msg.payload);
        autoDetectSalesforceSession().then((autoRes) => {
          if (autoRes) setConnection(autoRes.connection);
        });
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(messageListener);
      return () => chrome.runtime.onMessage.removeListener(messageListener);
    }
  }, []);

  const handleCloseHub = () => {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'forcelens-hub', type: 'CLOSE_HUB' }, '*');
    }
  };

  const handleConnectOrg = async (orgType: OrgType, customDomain?: string, clientId?: string) => {
    const conn = await initiateOAuthFlow({ orgType, customDomain, clientId });
    setConnection(conn);
    setIsMockMode(false);
  };

  const handleDisconnect = async () => {
    await disconnectSession();
    setConnection(null);
    setIsMockMode(false);
  };

  const handleToggleMockMode = (enabled: boolean) => {
    setIsMockMode(enabled);
    if (enabled) {
      setConnection(MOCK_ORG_CONNECTION);
      setRecordContext(MOCK_RECORD_CONTEXT);
    } else {
      setConnection(null);
      setRecordContext(null);
    }
  };

  const handleOpenFeature = (feature: FeatureTabId) => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage(
        { type: 'OPEN_FEATURE_TAB', feature, context: recordContext },
        () => {
          handleCloseHub();
        }
      );
    } else if (typeof window !== 'undefined') {
      window.open(`app.html?feature=${feature}`, '_blank', 'noopener,noreferrer');
      handleCloseHub();
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 text-slate-800 overflow-hidden">
      {/* Top Bar with Close Drawer action */}
      <div className="relative">
        <Header
          connection={connection}
          onOpenConnect={() => setIsConnectOpen(true)}
          onDisconnect={handleDisconnect}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
        <button
          onClick={handleCloseHub}
          title="Close ForceLens Drawer (Esc)"
          aria-label="Close ForceLens Drawer"
          className="absolute top-2.5 right-2.5 p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors z-40"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Hub Content */}
      <main className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {/* Session & Org Details Card */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Active Org & Session
              </h2>
            </div>
            <button
              onClick={loadSessionAndContext}
              disabled={isRefreshing}
              className="inline-flex items-center text-[11px] font-medium text-blue-600 hover:text-blue-800"
            >
              <RefreshCw className={`w-3 h-3 mr-1 ${isRefreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>

          {connection ? (
            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200/80 rounded-lg p-2.5">
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Org</span>
                <span className="font-semibold text-slate-800 truncate block" title={connection.orgAlias || connection.orgId}>
                  {connection.orgAlias || connection.orgId}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Environment</span>
                <span className="inline-flex items-center font-semibold text-emerald-700 capitalize">
                  <CheckCircle2 className="w-3 h-3 mr-1 shrink-0" />
                  {connection.orgType}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-[10px] text-slate-400 font-semibold uppercase block">Instance URL</span>
                <span className="font-mono text-[11px] text-slate-600 truncate block" title={connection.instanceUrl}>
                  {connection.instanceUrl}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs text-amber-900">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>No active Salesforce session detected.</span>
              </div>
              <button
                onClick={() => setIsConnectOpen(true)}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded text-[11px]"
              >
                Connect
              </button>
            </div>
          )}
        </section>

        {/* Active Record Context */}
        <RecordContextCard
          context={recordContext}
          onRefresh={loadSessionAndContext}
          onManualContextChange={(ctx) => {
            setRecordContext(ctx);
            if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
              chrome.runtime.sendMessage({ type: 'SET_RECORD_CONTEXT', payload: ctx });
            }
          }}
        />

        {/* Feature Buttons Section */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              ForceLens Features
            </h2>
            <span className="text-[10px] text-slate-400 font-medium">
              Opens in new workspace tab
            </span>
          </div>

          {/* Feature 1: Record Access Explainer */}
          <button
            type="button"
            onClick={() => handleOpenFeature('explainer')}
            className="w-full text-left group bg-white hover:bg-blue-50/60 border border-slate-200 hover:border-blue-400 rounded-xl p-3.5 shadow-sm transition-all flex items-start space-x-3"
          >
            <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Record Access Explainer
                </span>
                <span className="inline-flex items-center text-[11px] font-semibold text-blue-600">
                  Open
                  <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Audit why any user can or cannot view, edit, or delete records with Sharing Provenance, FLS, Diff Mode, and AI Copilot.
              </p>
            </div>
          </button>

          {/* Feature 2: Test Data Studio */}
          <button
            type="button"
            onClick={() => handleOpenFeature('studio')}
            className="w-full text-left group bg-white hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-400 rounded-xl p-3.5 shadow-sm transition-all flex items-start space-x-3"
          >
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
              <DatabaseZap className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                    Test Data Studio
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700">
                    New
                  </span>
                </div>
                <span className="inline-flex items-center text-[11px] font-semibold text-indigo-600">
                  Open
                  <ArrowUpRight className="w-3.5 h-3.5 ml-0.5" />
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                5-layer schema, VR, Flow & Apex inspection with Composite Graph creation, self-healing DML retries, and one-click rollback.
              </p>
            </div>
          </button>
        </section>
      </main>

      <footer className="px-3.5 py-2 bg-white border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
        <span>ForceLens Companion</span>
        <span>Drag right-edge tab to reposition</span>
      </footer>

      <ConnectModal
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        onConnect={handleConnectOrg}
        onEnableMockMode={() => handleToggleMockMode(true)}
        onAutoConnected={() => {
          getOrgConnection().then((conn) => {
            if (conn) setConnection(conn);
          });
        }}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isMockMode={isMockMode}
        onToggleMockMode={handleToggleMockMode}
      />
    </div>
  );
};
