import React, { useState } from 'react';
import { Shield, Settings, LogOut, Link2, ExternalLink, FileText, CheckCircle2, AlertCircle, Sparkles, Key, Check, User } from 'lucide-react';
import { OrgConnection } from '../types';
import { openSidePanel } from '../utils/sidepanel';
import { getFrontdoorSessionUrl } from '../auth/salesforce-session';

interface HeaderProps {
  connection: OrgConnection | null;
  onOpenConnect: () => void;
  onDisconnect: () => void;
  onOpenSettings: () => void;
  onOpenExport?: () => void;
  onOpenAi?: () => void;
  onOpenSidePanel?: () => void;
  isPopup?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  connection,
  onOpenConnect,
  onDisconnect,
  onOpenSettings,
  onOpenExport,
  onOpenAi,
  onOpenSidePanel,
  isPopup = false,
}) => {
  const [copiedSession, setCopiedSession] = useState(false);

  const handleCopyFrontdoor = async () => {
    try {
      const url = await getFrontdoorSessionUrl();
      if (url) {
        await navigator.clipboard.writeText(url);
        setCopiedSession(true);
        setTimeout(() => setCopiedSession(false), 2000);
      }
    } catch {
      // ignore
    }
  };

  const handleOpenSidePanel = () => {
    if (onOpenSidePanel) {
      onOpenSidePanel();
      return;
    }
    openSidePanel();
  };

  const userFullName =
    connection?.displayName ||
    connection?.fullName ||
    (connection?.orgAlias && connection.orgAlias.includes(' • ')
      ? connection.orgAlias.split(' • ')[1].trim()
      : connection?.username) ||
    'User';

  return (
    <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-sm sticky top-0 z-30">
      <div className="flex items-center space-x-2.5">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm ring-2 ring-blue-100">
          <Shield className="w-5 h-5 text-white stroke-[2.2]" />
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 tracking-tight leading-tight">
            ForceLens
          </h1>
          <p className="text-[11px] text-slate-500 font-medium leading-none mt-0.5">
            Salesforce Record Access Explainer
          </p>
        </div>
      </div>

      <div className="flex items-center flex-wrap gap-1.5">
        {connection ? (
          <>
            {/* Separate User Name Badge with User Icon */}
            <div
              className="flex items-center bg-slate-50 border border-slate-200 rounded-md px-2 py-1 space-x-1.5 text-xs text-slate-700 shadow-2xs"
              title={connection.username || ''}
            >
              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="max-w-[120px] truncate font-medium">
                {userFullName}
              </span>
            </div>

            {/* Separate Copy Session URL Button with Popup */}
            <div className="relative inline-flex items-center">
              <button
                onClick={handleCopyFrontdoor}
                className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-semibold border transition-all shadow-2xs ${
                  copiedSession
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:border-blue-300'
                }`}
              >
                {copiedSession ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 mr-1 shrink-0" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Key className="w-3.5 h-3.5 text-amber-500 mr-1 shrink-0" />
                    <span>Copy Session URL</span>
                  </>
                )}
              </button>
              {copiedSession && (
                <div className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-medium px-2 py-1 rounded shadow-lg whitespace-nowrap z-50 flex items-center space-x-1 pointer-events-none animate-in fade-in duration-150">
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>Copied Session URL to Clipboard!</span>
                </div>
              )}
            </div>

            {/* Separate Disconnect Button */}
            <button
              onClick={onDisconnect}
              title="Disconnect Org"
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <button
            onClick={onOpenConnect}
            className="inline-flex items-center px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
          >
            <Link2 className="w-3.5 h-3.5 mr-1" />
            Connect
          </button>
        )}

        {onOpenExport && (
          <button
            onClick={onOpenExport}
            title="Export Diagnostic Summary"
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
          >
            <FileText className="w-4 h-4" />
          </button>
        )}

        {onOpenAi && (
          <button
            onClick={onOpenAi}
            title="Open AI Explainer (ChatGPT / Claude / Copilot)"
            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-md transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-500 fill-current" />
          </button>
        )}

        <button
          onClick={onOpenSettings}
          title="Settings & Credentials"
          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>

        {isPopup && (
          <button
            onClick={handleOpenSidePanel}
            title="Open in Side Panel"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition-colors ml-1"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
};
