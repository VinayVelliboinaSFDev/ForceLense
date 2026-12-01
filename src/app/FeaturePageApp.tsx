import React, { useState, useEffect } from 'react';
import { Header } from '../components/Header';
import { AccessExplainerWorkspace } from '../components/AccessExplainerWorkspace';
import { TestDataStudioWorkspace } from '../features/test-data-studio/TestDataStudioWorkspace';
import { DiagnosticModal } from '../components/DiagnosticModal';
import { SettingsModal } from '../components/SettingsModal';
import { ConnectModal } from '../components/ConnectModal';
import {
  MOCK_RECORD_CONTEXT,
  MOCK_ORG_CONNECTION,
  MOCK_TARGET_USERS,
  MOCK_ANALYSIS_RESULT,
} from '../components/MockData';
import {
  SalesforceRecordContext,
  OrgConnection,
  TargetUser,
  AnalysisResult,
  OrgType,
  FeatureTabId,
} from '../types';
import { getOrgConnection, disconnectSession } from '../auth/token-store';
import { initiateOAuthFlow } from '../auth/oauth';
import { autoDetectSalesforceSession } from '../auth/salesforce-session';
import { ShieldCheck, DatabaseZap } from 'lucide-react';

function getInitialFeature(): FeatureTabId {
  if (typeof window === 'undefined') return 'explainer';
  const params = new URLSearchParams(window.location.search);
  return params.get('feature') === 'studio' ? 'studio' : 'explainer';
}

export const FeaturePageApp: React.FC = () => {
  const [feature, setFeature] = useState<FeatureTabId>(getInitialFeature);
  const [connection, setConnection] = useState<OrgConnection | null>(null);
  const [recordContext, setRecordContext] = useState<SalesforceRecordContext | null>(null);
  const [selectedUser, setSelectedUser] = useState<TargetUser | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<'ai' | 'diff' | 'fields' | 'sharing' | 'evidence' | 'limitations'>('ai');

  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isMockMode, setIsMockMode] = useState(false);

  useEffect(() => {
    autoDetectSalesforceSession().then((autoRes) => {
      if (autoRes) {
        setConnection(autoRes.connection);
      } else {
        getOrgConnection().then((conn) => {
          if (conn) setConnection(conn);
        });
      }
    });

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'GET_RECORD_CONTEXT' }, (res) => {
        if (res?.context) {
          setRecordContext(res.context);
        }
      });
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('feature', feature);
      window.history.replaceState({}, '', url.toString());
      document.title =
        feature === 'studio'
          ? 'ForceLens — Test Data Studio'
          : 'ForceLens — Record Access Explainer';
    }
  }, [feature]);

  const handleToggleMockMode = (enabled: boolean) => {
    setIsMockMode(enabled);
    if (enabled) {
      setConnection(MOCK_ORG_CONNECTION);
      setRecordContext(MOCK_RECORD_CONTEXT);
      setSelectedUser(MOCK_TARGET_USERS[0]);
      setAnalysisResult(MOCK_ANALYSIS_RESULT);
    } else {
      setConnection(null);
      setRecordContext(null);
      setSelectedUser(null);
      setAnalysisResult(null);
    }
  };

  const handleRefreshContext = () => {
    autoDetectSalesforceSession().then((autoRes) => {
      if (autoRes) setConnection(autoRes.connection);
    });

    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'GET_RECORD_CONTEXT' }, (res) => {
        if (res?.context) {
          setRecordContext(res.context);
        }
      });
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
    setAnalysisResult(null);
    setIsMockMode(false);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-100 text-slate-800">
      <Header
        connection={connection}
        onOpenConnect={() => setIsConnectOpen(true)}
        onDisconnect={handleDisconnect}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenExport={feature === 'explainer' && analysisResult ? () => setIsExportOpen(true) : undefined}
        onOpenAi={
          feature === 'explainer' && analysisResult ? () => setActiveTab('ai') : undefined
        }
      />

      {/* Full-Page Feature Workspace Switcher Bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setFeature('explainer')}
              className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                feature === 'explainer'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
              Record Access Explainer
            </button>
            <button
              type="button"
              onClick={() => setFeature('studio')}
              className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                feature === 'studio'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <DatabaseZap className="w-3.5 h-3.5 mr-1.5" />
              Test Data Studio
            </button>
          </div>

          <span className="text-[11px] text-slate-500">
            {feature === 'studio'
              ? '5-Layer Metadata Discovery • Composite Graph Builder • Self-Healing DML'
              : 'Evidence-Backed Record Access, Object CRUD, FLS & Sharing Intelligence'}
          </span>
        </div>
      </div>

      {/* Main Centered Full-Page Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 md:p-6">
        {feature === 'explainer' ? (
          <AccessExplainerWorkspace
            connection={connection}
            recordContext={recordContext}
            onRecordContextChange={setRecordContext}
            onRefreshContext={handleRefreshContext}
            isMockMode={isMockMode}
            onOpenSettings={() => setIsSettingsOpen(true)}
            analysisResult={analysisResult}
            onAnalysisResultChange={setAnalysisResult}
            selectedUser={selectedUser}
            onSelectUser={setSelectedUser}
            activeTab={activeTab}
            onActiveTabChange={setActiveTab}
          />
        ) : (
          <TestDataStudioWorkspace
            connection={connection}
            recordContext={recordContext}
            isMockMode={isMockMode}
          />
        )}
      </main>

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

      <DiagnosticModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        result={analysisResult}
      />
    </div>
  );
};
