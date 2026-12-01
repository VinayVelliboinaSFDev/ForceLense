import React, { useState, useEffect } from 'react';
import { Header } from '../components/Header';
import { AccessExplainerWorkspace } from '../components/AccessExplainerWorkspace';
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
} from '../types';
import { getOrgConnection, disconnectSession } from '../auth/token-store';
import { initiateOAuthFlow } from '../auth/oauth';
import { autoDetectSalesforceSession } from '../auth/salesforce-session';

export const SidePanelApp: React.FC = () => {
  const [connection, setConnection] = useState<OrgConnection | null>(null);
  const [recordContext, setRecordContext] = useState<SalesforceRecordContext | null>(null);
  const [selectedUser, setSelectedUser] = useState<TargetUser | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<'ai' | 'diff' | 'fields' | 'sharing' | 'evidence' | 'limitations'>('ai');

  // Modals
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
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden text-slate-800">
      <Header
        connection={connection}
        onOpenConnect={() => setIsConnectOpen(true)}
        onDisconnect={handleDisconnect}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenExport={analysisResult ? () => setIsExportOpen(true) : undefined}
        onOpenAi={analysisResult ? () => setActiveTab('ai') : undefined}
      />

      <main className="flex-1 overflow-y-auto p-3">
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
