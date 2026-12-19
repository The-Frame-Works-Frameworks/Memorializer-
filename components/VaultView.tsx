import React, { useEffect, useState } from 'react';
import type {
  Archive,
  ModelLayerStatus,
  ThinkingRole,
  VaultAccessTier,
  VaultExceptionRule,
  VaultSecret,
  VaultVerificationLog,
} from '../types';
import {
  getAccessToken,
  googleSignIn,
  subscribeToAccessToken,
} from '../lib/firebase';
import {
  VAULT_TIER_META,
  sealVaultSecretClient,
  verifyAgentVaultAccess,
} from '../services/agentWebCapabilitiesService';
import {
  CheckIcon,
  KeyIcon,
  LockClosedIcon,
  PlusIcon,
  ShieldCheckIcon,
  TrashIcon,
  XMarkIcon,
} from './Icons';

interface VaultViewProps {
  archive: Archive;
  onUpdateArchive: (archive: Archive) => void;
  modelStatus?: ModelLayerStatus | null;
  onOpenApiScout?: () => void;
}

const ALL_ROLES: ThinkingRole[] = [
  'Orchestrator',
  'Director',
  'Governor',
  'Analyst',
  'Synthesizer',
  'Builder',
  'Auditor',
  'Memory',
];

const ALL_METHODS: ('GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE')[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];

export const VaultView: React.FC<VaultViewProps> = ({
  archive,
  onUpdateArchive,
  onOpenApiScout,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState<VaultSecret['category']>('api_key');
  const [newTier, setNewTier] = useState<VaultAccessTier>('T1_SCOPED_PROXY');
  const [newDomains, setNewDomains] = useState('api.github.com');
  const [newUsernameOrEmail, setNewUsernameOrEmail] = useState('');
  const [newLoginUrl, setNewLoginUrl] = useState('');
  const [newAppPackage, setNewAppPackage] = useState('');
  const [newAdvocacyNote, setNewAdvocacyNote] = useState('');
  const [newMethods, setNewMethods] = useState<('GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE')[]>(['GET', 'POST']);
  const [newAllowedAgents, setNewAllowedAgents] = useState<string>('*');
  const [newAllowedRoles, setNewAllowedRoles] = useState<ThinkingRole[]>([]);
  const [newMaxCallsPerHour, setNewMaxCallsPerHour] = useState<string>('60');
  const [blockFinancial, setBlockFinancial] = useState(true);
  const [blockDelete, setBlockDelete] = useState(true);
  const [blockCoreArchitecture, setBlockCoreArchitecture] = useState(true);
  const [isSealing, setIsSealing] = useState(false);
  const [sealError, setSealError] = useState<string | null>(null);
  const [newPolicyJson, setNewPolicyJson] = useState(
    '{\n  "readOnly": false,\n  "requirePhoneForWrites": false\n}'
  );

  // Exception Editor Modal / Inline Drawer per secret
  const [editingSecretId, setEditingSecretId] = useState<string | null>(null);
  const [exAgentId, setExAgentId] = useState<string>('*');
  const [exRole, setExRole] = useState<ThinkingRole | ''>('');
  const [exOverrideTier, setExOverrideTier] = useState<VaultAccessTier>('T1_SCOPED_PROXY');
  const [exExtraDomains, setExExtraDomains] = useState('');
  const [exExpiresHours, setExExpiresHours] = useState('24');
  const [exReason, setExReason] = useState('');

  // A.D.A.M. Self-Verification Simulator
  const agents = archive.agents || [];
  const secrets = archive.vaultSecrets || [];
  const logs = archive.vaultVerificationLogs || [];

  const [simAgentId, setSimAgentId] = useState<string>(agents[0]?.id || 'agent-orchestrator');
  const [simSecretId, setSimSecretId] = useState<string>(secrets[0]?.id || '');
  const [simUrl, setSimUrl] = useState('https://api.github.com/user');
  const [simMethod, setSimMethod] = useState<'GET' | 'POST' | 'DELETE'>('GET');
  const [simActionSummary, setSimActionSummary] = useState('');
  const [simResult, setSimResult] = useState<{
    decision: string;
    tierEvaluated: string;
    exceptionAppliedId?: string;
    riskCategory?: string;
    requiresHumanLock?: boolean;
    reason: string;
    targetDomain: string;
  } | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  // Google Workspace in-memory session state
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleAuthMsg, setGoogleAuthMsg] = useState<string | null>(null);

  useEffect(() => {
    getAccessToken().then((t) => setGoogleToken(t));
    return subscribeToAccessToken((t) => setGoogleToken(t));
  }, []);

  useEffect(() => {
    if (!simSecretId && secrets.length > 0) {
      setSimSecretId(secrets[0].id);
    }
  }, [secrets, simSecretId]);

  const handleWorkspaceConnect = async () => {
    setGoogleAuthMsg(null);
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setGoogleToken(res.accessToken);
        setGoogleAuthMsg(`Active Workspace Session: ${res.user.email || 'Authorized'}`);
      }
    } catch (err: any) {
      setGoogleAuthMsg(err?.message || 'Sign-in cancelled or failed.');
    }
  };

  const handleAddSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newValue.trim()) return;
    setIsSealing(true);
    setSealError(null);

    try {
      const { sealedEnvelope, secretPreview } = await sealVaultSecretClient(newValue.trim());

      const domains = newDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);
      const agentIds = newAllowedAgents
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

      const newSecret: VaultSecret = {
        id: `secret-${Date.now()}`,
        key: newKey.trim(),
        value: '[SEALED_IN_VAULT]',
        sealedEnvelope,
        secretPreview,
        description: newDesc.trim(),
        category: newCat,
        updatedAt: new Date().toISOString(),
        usernameOrEmail: newUsernameOrEmail.trim() || undefined,
        loginUrl: newLoginUrl.trim() || undefined,
        appPackage: newAppPackage.trim() || undefined,
        advocacyNote: newAdvocacyNote.trim() || undefined,
        accessTier: newTier,
        allowedAgentIds: agentIds.length > 0 ? agentIds : ['*'],
        allowedRoles: newAllowedRoles,
        allowedDomains: domains,
        allowedMethods: newMethods.length > 0 ? newMethods : ['GET'],
        maxRequestsPerHour: Math.max(1, Math.min(2000, Number(newMaxCallsPerHour) || 60)),
        criticalGatePolicy: {
          blockFinancial,
          blockDelete,
          blockCoreArchitecture,
        },
        programmablePolicy: newPolicyJson.trim() || undefined,
        exceptions: [],
      };

      onUpdateArchive({
        ...archive,
        vaultSecrets: [newSecret, ...secrets],
      });

      setNewKey('');
      setNewValue('');
      setNewDesc('');
      setNewUsernameOrEmail('');
      setNewLoginUrl('');
      setNewAppPackage('');
      setNewAdvocacyNote('');
      setShowAddForm(false);
      setSimSecretId(newSecret.id);
    } catch (err: any) {
      setSealError(err?.message || 'Failed to AES-256-GCM seal Vault secret.');
    } finally {
      setIsSealing(false);
    }
  };

  const handleDeleteSecret = (id: string) => {
    onUpdateArchive({
      ...archive,
      vaultSecrets: secrets.filter((s) => s.id !== id),
    });
    if (editingSecretId === id) setEditingSecretId(null);
  };

  const handleUpdateSecretTier = (secretId: string, accessTier: VaultAccessTier) => {
    onUpdateArchive({
      ...archive,
      vaultSecrets: secrets.map((s) =>
        s.id === secretId ? { ...s, accessTier, updatedAt: new Date().toISOString() } : s
      ),
    });
  };

  const handleAddException = (secretId: string) => {
    if (!exReason.trim()) return;
    const hours = Math.max(1, Number(exExpiresHours) || 24);
    const rule: VaultExceptionRule = {
      id: `ex-${Date.now().toString(36)}`,
      agentId: exAgentId.trim() || '*',
      role: exRole || undefined,
      overrideTier: exOverrideTier,
      extraDomains: exExtraDomains
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
      expiresAt: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
      reason: exReason.trim(),
    };

    onUpdateArchive({
      ...archive,
      vaultSecrets: secrets.map((s) =>
        s.id === secretId
          ? {
              ...s,
              exceptions: [rule, ...(s.exceptions || [])],
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
    });

    setExReason('');
    setExExtraDomains('');
  };

  const handleRemoveException = (secretId: string, exceptionId: string) => {
    onUpdateArchive({
      ...archive,
      vaultSecrets: secrets.map((s) =>
        s.id === secretId
          ? {
              ...s,
              exceptions: (s.exceptions || []).filter((ex) => ex.id !== exceptionId),
              updatedAt: new Date().toISOString(),
            }
          : s
      ),
    });
  };

  const handleRunVerificationSimulation = async () => {
    setSimError(null);
    const agent = agents.find((a) => a.id === simAgentId);
    const secret = secrets.find((s) => s.id === simSecretId);
    if (!agent || !secret) {
      setSimError('Select both an agent and a deposited Vault secret to simulate verification.');
      return;
    }

    const holon = (archive.holonNodes || []).find(
      (h) => h.agentId === agent.id || h.leadMemberId === agent.id
    );
    try {
      const res = await verifyAgentVaultAccess({
        agent: { id: agent.id, name: agent.name, role: agent.role },
        secret,
        targetUrl: simUrl,
        method: simMethod,
        actionSummary: simActionSummary.trim() || undefined,
        holonId: holon?.id,
        holonAllowedTools: holon?.charter?.allowedTools,
      });
      setSimResult(res);

      const logEntry: VaultVerificationLog = {
        id: `vlog-${Date.now()}`,
        secretId: secret.id,
        secretKey: secret.key,
        agentId: agent.id,
        agentName: agent.name,
        agentRole: agent.role,
        holonId: holon?.id,
        targetDomain: res.targetDomain,
        method: simMethod,
        tierEvaluated: res.tierEvaluated,
        exceptionAppliedId: res.exceptionAppliedId,
        riskCategory: res.riskCategory,
        requiresHumanLock: res.requiresHumanLock,
        decision: res.decision,
        reason: res.reason,
        timestamp: new Date().toISOString(),
      };

      onUpdateArchive({
        ...archive,
        vaultVerificationLogs: [logEntry, ...logs].slice(0, 50),
      });
    } catch (err: any) {
      setSimError(err?.message || 'Verification simulation failed.');
    }
  };

  const toggleMethod = (m: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE') => {
    setNewMethods((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]
    );
  };

  const toggleRole = (r: ThinkingRole) => {
    setNewAllowedRoles((prev) =>
      prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
    );
  };

  return (
    <div className="w-full space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gold/15 border border-gold/30 rounded-sm flex items-center justify-center text-gold">
              <LockClosedIcon className="w-5 h-5" />
            </div>
            <h2 className="font-display text-3xl text-parchment tracking-tight">
              Programmable Agent Secrets Vault
            </h2>
          </div>
          <p className="text-xs font-mono text-slate-400">
            Tiered ACL Policies · Agent Exception Rules · Server-Side Proxy Injection · A.D.A.M. Self-Verification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenApiScout && (
            <button
              type="button"
              onClick={onOpenApiScout}
              className="px-4 py-2 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 text-xs font-mono uppercase tracking-wider rounded-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              API &amp; Key Scout
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-gold/15 hover:bg-gold/25 border border-gold/40 text-gold text-xs font-mono uppercase tracking-wider rounded-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showAddForm ? <XMarkIcon className="w-4 h-4" /> : <PlusIcon className="w-4 h-4" />}
            {showAddForm ? 'Cancel Deposit' : 'Deposit Scoped Secret'}
          </button>
        </div>
      </div>

      {/* Asymmetric Split Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (4 cols): Workspace OAuth Bridge & A.D.A.M. Self-Verification Simulator */}
        <div className="lg:col-span-4 space-y-5">
          {/* Google Workspace In-Memory OAuth Card */}
          <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-gold flex items-center gap-2">
                <ShieldCheckIcon className="w-4 h-4" />
                Workspace OAuth Perimeter
              </h3>
              <span
                className={`text-xs font-mono ${
                  googleToken ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {googleToken ? '● Connected' : '○ Disconnected'}
              </span>
            </div>

            <div className="p-3.5 bg-[#07090E] border border-white/10 rounded-sm space-y-2 text-xs font-mono">
              <div className="text-slate-300">
                Active Scopes: Drive · Docs · Gmail · Calendar · Sheets
              </div>
              <div className="text-[11px] text-slate-400 leading-relaxed">
                Tokens remain strictly in client memory and are passed per-action via Bearer headers to verified agent workspace proxies.
              </div>
            </div>

            <button
              type="button"
              onClick={handleWorkspaceConnect}
              className="w-full py-2 px-4 bg-white text-slate-900 hover:bg-slate-100 text-xs font-sans font-semibold rounded-sm transition-colors cursor-pointer"
            >
              {googleToken ? 'Refresh Google Workspace Session' : 'Sign in with Google Workspace'}
            </button>
            {googleAuthMsg && (
              <div className="text-[11px] font-mono text-cyan-300">{googleAuthMsg}</div>
            )}
          </div>

          {/* A.D.A.M. Self-Verification Simulator */}
          <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-cyan-300">
                A.D.A.M. Self-Verification Probe
              </h3>
              <p className="text-xs text-slate-400">
                Simulate an internal agent requesting a Vault secret against a target URL before runtime execution.
              </p>
            </div>

            <div className="space-y-3 text-xs font-mono">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Requesting Agent</label>
                <select
                  value={simAgentId}
                  onChange={(e) => setSimAgentId(e.target.value)}
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Vault Secret Handle</label>
                <select
                  value={simSecretId}
                  onChange={(e) => setSimSecretId(e.target.value)}
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                >
                  {secrets.length === 0 ? (
                    <option value="">No secrets deposited yet</option>
                  ) : (
                    secrets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.key} ({VAULT_TIER_META[s.accessTier || 'T1_SCOPED_PROXY'].code})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1">
                  <label className="text-[11px] text-slate-400">Target Endpoint URL</label>
                  <input
                    type="text"
                    value={simUrl}
                    onChange={(e) => setSimUrl(e.target.value)}
                    placeholder="https://api.github.com/user"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Method</label>
                  <select
                    value={simMethod}
                    onChange={(e) => setSimMethod(e.target.value as 'GET' | 'POST' | 'DELETE')}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Action Context (Tests T3 Gate Triggers)</label>
                <input
                  type="text"
                  value={simActionSummary}
                  onChange={(e) => setSimActionSummary(e.target.value)}
                  placeholder="Optional (e.g. Read repo commits or Stripe checkout)"
                  className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                />
              </div>

              <button
                type="button"
                onClick={handleRunVerificationSimulation}
                disabled={secrets.length === 0}
                className="w-full py-2 px-4 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 rounded-sm transition-colors cursor-pointer disabled:opacity-40"
              >
                Run A.D.A.M. Self-Verification Check
              </button>

              {simError && (
                <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-sm text-rose-300">
                  {simError}
                </div>
              )}

              {simResult && (
                <div
                  className={`p-3 bg-[#07090E] border rounded-sm space-y-1.5 ${
                    simResult.requiresHumanLock ? 'border-rose-500/60' : 'border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-semibold ${
                        simResult.requiresHumanLock
                          ? 'text-rose-400'
                          : simResult.decision === 'ALLOW'
                          ? 'text-emerald-400'
                          : simResult.decision === 'ESCALATE_PAGER'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {simResult.requiresHumanLock
                        ? `▲ T3 Human Lock (${simResult.riskCategory || 'CRITICAL'})`
                        : simResult.decision === 'ALLOW'
                        ? '● Verified Allow'
                        : simResult.decision === 'ESCALATE_PAGER'
                        ? '▲ Escalate to Phone Pager'
                        : '✖ Denied by Policy'}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {VAULT_TIER_META[simResult.tierEvaluated as VaultAccessTier]?.code || simResult.tierEvaluated}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{simResult.reason}</p>
                  {simResult.exceptionAppliedId && (
                    <div className="text-[11px] text-gold">
                      Exception Override Used: {simResult.exceptionAppliedId}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (8 cols): Deposit Form, Tiered Registry, Exceptions & Audit Ledger */}
        <div className="lg:col-span-8 space-y-6">
          {showAddForm && (
            <form
              onSubmit={handleAddSecret}
              className="bg-[#0B0E14] border border-gold/40 rounded-sm p-5 space-y-4"
            >
              <h3 className="text-sm font-medium text-gold">
                Deposit Programmable Vault Secret
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Secret Key Identifier</label>
                  <input
                    required
                    type="text"
                    value={newKey}
                    onChange={(e) => setNewKey(e.target.value)}
                    placeholder="GITHUB_PAT_TOKEN"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-gold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Category</label>
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value as any)}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-gold outline-none focus:border-gold"
                  >
                    <option value="api_key">API Key</option>
                    <option value="login_credential">App / Web Login (1Password-Style)</option>
                    <option value="email_account">Email Identity / SMTP / Alias</option>
                    <option value="totp_seed">2FA / TOTP Seed</option>
                    <option value="oauth_token">OAuth / Service Token</option>
                    <option value="service_account">Service Account</option>
                    <option value="other">Webhook / Other Secret</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Restriction Tier</label>
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as VaultAccessTier)}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-cyan-300 outline-none focus:border-gold"
                  >
                    <option value="T0_OPEN_READ">T0 · Open Read-Only</option>
                    <option value="T1_SCOPED_PROXY">T1 · Scoped Tool Proxy</option>
                    <option value="T2_PAGER_ESCALATE">T2 · Phone / Pager Escalation</option>
                    <option value="T3_HUMAN_LOCK">T3 · Explicit Lock (Exception Only)</option>
                  </select>
                </div>
              </div>

              {(newCat === 'login_credential' || newCat === 'email_account' || newCat === 'totp_seed') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-sm">
                  <div className="space-y-1">
                    <label className="text-[11px] text-cyan-300">Username / Email Login</label>
                    <input
                      type="text"
                      value={newUsernameOrEmail}
                      onChange={(e) => setNewUsernameOrEmail(e.target.value)}
                      placeholder="adam.kreftmercer@gmail.com"
                      className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-cyan-300">Login Portal URL</label>
                    <input
                      type="text"
                      value={newLoginUrl}
                      onChange={(e) => setNewLoginUrl(e.target.value)}
                      placeholder="https://github.com/login"
                      className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-cyan-300">Android App / Package (Optional)</label>
                    <input
                      type="text"
                      value={newAppPackage}
                      onChange={(e) => setNewAppPackage(e.target.value)}
                      placeholder="com.termux or com.google.android.gm"
                      className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-cyan-300">Digital Twin Advocacy Boundary</label>
                    <input
                      type="text"
                      value={newAdvocacyNote}
                      onChange={(e) => setNewAdvocacyNote(e.target.value)}
                      placeholder="Sign in & handle support; escalate billing via Pager"
                      className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Secret Value (Masked in UI; Injected Server-Side)</label>
                  <input
                    required
                    type="password"
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    placeholder="Paste password, API key, email app password, or TOTP seed..."
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-gold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Allowed Hostnames (Comma-Separated)</label>
                  <input
                    type="text"
                    value={newDomains}
                    onChange={(e) => setNewDomains(e.target.value)}
                    placeholder="api.github.com, hooks.slack.com"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-400">Allowed Agent IDs (* for all conditional)</label>
                  <input
                    type="text"
                    value={newAllowedAgents}
                    onChange={(e) => setNewAllowedAgents(e.target.value)}
                    placeholder="* or agent-orchestrator, agent-builder"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-gold"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-400">Allowed Roles (Empty = Any Permitted ID)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_ROLES.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`px-2 py-1 text-[11px] rounded-sm border cursor-pointer ${
                          newAllowedRoles.includes(role)
                            ? 'bg-cyan-950/60 border-cyan-400 text-cyan-300'
                            : 'bg-[#07090E] border-white/15 text-slate-400'
                        }`}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div className="space-y-1.5">
                  <label className="text-[11px] text-slate-400">Allowed HTTP Methods</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_METHODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMethod(m)}
                        className={`px-2.5 py-1 text-[11px] rounded-sm border cursor-pointer ${
                          newMethods.includes(m)
                            ? 'bg-gold/20 border-gold text-gold'
                            : 'bg-[#07090E] border-white/15 text-slate-400'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Description</label>
                  <input
                    type="text"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Purpose and scope boundaries"
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400">Max Calls / Hour</label>
                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={newMaxCallsPerHour}
                    onChange={(e) => setNewMaxCallsPerHour(e.target.value)}
                    className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-2 text-parchment tabular-nums outline-none focus:border-gold"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-[11px] text-slate-400">T3 Human-Lock Red-Lines (Phone Auto-Sign Blocked)</label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setBlockFinancial(!blockFinancial)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-sm border cursor-pointer ${
                        blockFinancial
                          ? 'bg-rose-950/60 border-rose-400/60 text-rose-300'
                          : 'bg-[#07090E] border-white/15 text-slate-400'
                      }`}
                    >
                      {blockFinancial ? '● Lock Financial Spend' : '○ Financial Unlocked'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlockDelete(!blockDelete)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-sm border cursor-pointer ${
                        blockDelete
                          ? 'bg-rose-950/60 border-rose-400/60 text-rose-300'
                          : 'bg-[#07090E] border-white/15 text-slate-400'
                      }`}
                    >
                      {blockDelete ? '● Lock Destructive DELETE' : '○ DELETE Unlocked'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlockCoreArchitecture(!blockCoreArchitecture)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-sm border cursor-pointer ${
                        blockCoreArchitecture
                          ? 'bg-rose-950/60 border-rose-400/60 text-rose-300'
                          : 'bg-[#07090E] border-white/15 text-slate-400'
                      }`}
                    >
                      {blockCoreArchitecture ? '● Lock Core Architecture' : '○ Architecture Unlocked'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs font-mono">
                <label className="text-[11px] text-slate-400">Programmable Policy Rule (JSON Constraints)</label>
                <textarea
                  value={newPolicyJson}
                  onChange={(e) => setNewPolicyJson(e.target.value)}
                  className="w-full h-20 bg-[#07090E] border border-white/15 rounded-sm p-3 text-slate-200 outline-none focus:border-gold"
                />
              </div>

              {sealError && (
                <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-sm text-xs font-mono text-rose-300">
                  {sealError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSealing}
                  className="px-5 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-xs font-mono uppercase tracking-wider rounded-sm cursor-pointer disabled:opacity-50"
                >
                  {isSealing ? 'Sealing with AES-256-GCM...' : 'Seal & Save Secret Policy'}
                </button>
              </div>
            </form>
          )}

          {/* Active Secrets Registry */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-300">
                Active Secrets &amp; Access Tiers
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {secrets.length} credentials configured
              </span>
            </div>

            {secrets.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-white/15 rounded-sm bg-[#07090E] space-y-3">
                <p className="text-xs text-slate-400 font-mono">
                  No API keys or tokens deposited yet. Click Deposit Scoped Secret above or launch API &amp; Key Scout to auto-grab free public APIs.
                </p>
                {onOpenApiScout && (
                  <button
                    type="button"
                    onClick={onOpenApiScout}
                    className="px-4 py-2 bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/50 text-cyan-300 text-xs font-mono rounded-sm cursor-pointer"
                  >
                    Open API &amp; Key Scout
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {secrets.map((secret) => {
                  const tier = secret.accessTier || 'T1_SCOPED_PROXY';
                  const tierInfo = VAULT_TIER_META[tier];
                  const isEditing = editingSecretId === secret.id;
                  const exceptions = secret.exceptions || [];

                  return (
                    <div
                      key={secret.id}
                      className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-8 h-8 bg-[#07090E] border border-white/15 rounded-sm flex items-center justify-center text-gold shrink-0">
                            <KeyIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-sm font-semibold text-parchment font-mono">
                                {secret.key}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="font-mono text-cyan-300">
                                {tierInfo.code} {tierInfo.label}
                              </span>
                              <span className="text-slate-600">·</span>
                              <span className="font-mono text-slate-400">
                                {secret.category.replace('_', ' ')}
                              </span>
                              {secret.sealedEnvelope && (
                                <>
                                  <span className="text-slate-600">·</span>
                                  <span className="font-mono text-emerald-400">
                                    AES-256-GCM Sealed
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-2">
                              <span>
                                Masked:{' '}
                                {secret.secretPreview ||
                                  (secret.value === '[SEALED_IN_VAULT]'
                                    ? '•••sealed•••'
                                    : `${secret.value.slice(0, 3)}••••${secret.value.slice(-3)}`)}
                              </span>
                              <span>·</span>
                              <span>
                                Hosts: {(secret.allowedDomains || []).join(', ') || 'None (Closed)'}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                Cap: {secret.maxRequestsPerHour || 60}/hr
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {exceptions.length} exception{exceptions.length === 1 ? '' : 's'}
                              </span>
                            </div>
                            {(secret.usernameOrEmail || secret.loginUrl || secret.appPackage) && (
                              <div className="text-[11px] font-mono text-cyan-300/90 flex flex-wrap items-center gap-2 pt-0.5">
                                {secret.usernameOrEmail && <span>Login: {secret.usernameOrEmail}</span>}
                                {secret.loginUrl && <span>· Portal: {secret.loginUrl}</span>}
                                {secret.appPackage && <span>· App: {secret.appPackage}</span>}
                                {secret.advocacyNote && (
                                  <span className="text-emerald-300/90">· Twin: {secret.advocacyNote}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={tier}
                            onChange={(e) =>
                              handleUpdateSecretTier(secret.id, e.target.value as VaultAccessTier)
                            }
                            className="bg-[#07090E] border border-white/15 rounded-sm px-2.5 py-1.5 text-[11px] font-mono text-parchment outline-none focus:border-gold"
                          >
                            <option value="T0_OPEN_READ">T0 Open</option>
                            <option value="T1_SCOPED_PROXY">T1 Scoped</option>
                            <option value="T2_PAGER_ESCALATE">T2 Pager</option>
                            <option value="T3_HUMAN_LOCK">T3 Locked</option>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingSecretId(isEditing ? null : secret.id)
                            }
                            className="px-3 py-1.5 bg-[#07090E] hover:border-cyan-400/60 border border-white/15 text-cyan-300 text-[11px] font-mono rounded-sm cursor-pointer whitespace-nowrap"
                          >
                            {isEditing ? 'Close Policy' : 'Exceptions & Policy'}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteSecret(secret.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                            title="Delete secret"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="pt-3 border-t border-white/10 space-y-4 text-xs font-mono">
                          {/* Existing Exceptions */}
                          <div className="space-y-2">
                            <div className="text-[11px] text-slate-300 font-semibold">
                              Configured Agent Exceptions
                            </div>
                            {exceptions.length === 0 ? (
                              <div className="text-[11px] text-slate-500">
                                No exceptions active. Access follows base restriction tier ({tierInfo.code}).
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {exceptions.map((ex) => (
                                  <div
                                    key={ex.id}
                                    className="p-2.5 bg-[#07090E] border border-white/10 rounded-sm flex items-center justify-between gap-3"
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="text-parchment">
                                        {ex.agentId || '*'} {ex.role ? `(${ex.role})` : ''} → Override:{' '}
                                        <span className="text-emerald-400">{ex.overrideTier}</span>
                                      </div>
                                      <div className="text-[11px] text-slate-400">
                                        {ex.reason}
                                        {ex.extraDomains && ex.extraDomains.length > 0
                                          ? ` · Extra Hosts: ${ex.extraDomains.join(', ')}`
                                          : ''}
                                        {ex.expiresAt ? ` · Expires ${ex.expiresAt.slice(0, 16)}` : ''}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveException(secret.id, ex.id)}
                                      className="text-rose-400 hover:text-rose-300 text-[11px] cursor-pointer shrink-0"
                                    >
                                      Revoke
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Add New Exception Rule */}
                          <div className="p-3 bg-[#07090E] border border-white/10 rounded-sm space-y-3">
                            <div className="text-[11px] text-gold font-semibold">
                              Add Exception Override Rule
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <select
                                value={exAgentId}
                                onChange={(e) => setExAgentId(e.target.value)}
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                              >
                                <option value="*">Any Agent (*)</option>
                                {agents.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={exRole}
                                onChange={(e) => setExRole(e.target.value as ThinkingRole | '')}
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                              >
                                <option value="">Any Role</option>
                                {ALL_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={exOverrideTier}
                                onChange={(e) =>
                                  setExOverrideTier(e.target.value as VaultAccessTier)
                                }
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-emerald-300"
                              >
                                <option value="T0_OPEN_READ">Override → T0 Open</option>
                                <option value="T1_SCOPED_PROXY">Override → T1 Scoped</option>
                                <option value="T2_PAGER_ESCALATE">Override → T2 Pager</option>
                              </select>
                              <input
                                type="number"
                                min="1"
                                max="720"
                                value={exExpiresHours}
                                onChange={(e) => setExExpiresHours(e.target.value)}
                                placeholder="TTL hours"
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment tabular-nums"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={exExtraDomains}
                                onChange={(e) => setExExtraDomains(e.target.value)}
                                placeholder="Extra allowed hosts (e.g. api.openai.com)"
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                              />
                              <input
                                type="text"
                                value={exReason}
                                onChange={(e) => setExReason(e.target.value)}
                                placeholder="Exception rationale (required)"
                                className="bg-[#040508] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleAddException(secret.id)}
                                disabled={!exReason.trim()}
                                className="px-3 py-1.5 bg-emerald-950/60 border border-emerald-400/50 text-emerald-300 rounded-sm cursor-pointer disabled:opacity-40"
                              >
                                Grant Exception Rule
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Authorization Audit Ledger */}
          <div className="bg-[#0B0E14] border border-white/15 rounded-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-slate-300">
                A.D.A.M. Self-Verification Ledger
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {logs.length} checks logged
              </span>
            </div>
            {logs.length === 0 ? (
              <p className="text-xs font-mono text-slate-500">
                Run a simulated check or execute an agent tool call using a Vault reference to inspect live authorization traces.
              </p>
            ) : (
              <div className="divide-y divide-white/10 max-h-56 overflow-y-auto text-xs font-mono">
                {logs.slice(0, 15).map((entry) => (
                  <div key={entry.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={
                          entry.requiresHumanLock
                            ? 'text-rose-400 font-semibold'
                            : entry.decision === 'ALLOW'
                            ? 'text-emerald-400'
                            : entry.decision === 'ESCALATE_PAGER'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }
                      >
                        {entry.requiresHumanLock ? `T3_LOCK (${entry.riskCategory || 'CRITICAL'})` : entry.decision}
                      </span>{' '}
                      <span className="text-slate-500">·</span>{' '}
                      <span className="text-parchment">{entry.agentName}</span>{' '}
                      <span className="text-slate-500">→</span>{' '}
                      <span className="text-cyan-300">{entry.secretKey}</span>{' '}
                      <span className="text-slate-500">({entry.method} {entry.targetDomain})</span>
                      <div className="text-[11px] text-slate-400 truncate">{entry.reason}</div>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {entry.timestamp.slice(11, 19)} UTC
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
