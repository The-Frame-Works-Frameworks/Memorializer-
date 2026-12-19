import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  runTransaction,
  serverTimestamp,
  getDocFromServer,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import type {
  Archive,
  ThinkingAgent,
  AgentRunRecord,
  RunLedgerEvent,
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore operation warning:', JSON.stringify(errInfo));
}

export const checkConnection = async () => {
  if (!auth.currentUser) return;
  try {
    await getDocFromServer(doc(db, 'archives', auth.currentUser.uid));
  } catch {
    // Ignore transient offline or initial connection checks
  }
};

export const syncArchiveToRemote = async (userId: string, archive: Archive) => {
  const archivePath = `archives/${userId}`;
  try {
    const safeSourceDocs = (archive.sourceDocuments || []).slice(0, 60).map((d) => ({
      ...d,
      content:
        d.content.length > 6000
          ? d.content.slice(0, 6000) +
            '\n...[Truncated in Cloud Sync; full document retained locally]...'
          : d.content,
    }));

    const safeEntities = (archive.entities || []).map((e) => {
      const copy = { ...e };
      // Avoid storing huge base64 PNG strings if over 50KB in the main archive doc
      if (copy.spritePngUrl && copy.spritePngUrl.length > 48000) {
        delete copy.spritePngUrl;
      }
      return copy;
    });

    const safeVaultSecrets = (archive.vaultSecrets || []).slice(0, 50).map((s) => ({
      ...s,
      value: s.sealedEnvelope ? '[SEALED_IN_VAULT]' : s.value,
    }));

    const cleanArchive = JSON.parse(
      JSON.stringify({
        categories: archive.categories || [],
        globalInventory: archive.globalInventory || [],
        globalManifest: archive.globalManifest || '',
        entities: safeEntities,
        connections: archive.connections || [],
        sourceDocuments: safeSourceDocs,
        appConfig: archive.appConfig || null,
        workItems: (archive.workItems || []).slice(0, 500),
        claimLog: (archive.claimLog || []).slice(0, 500),
        agents: (archive.agents || []).slice(0, 100),
        playbooks: (archive.playbooks || []).slice(0, 100),
        approvals: (archive.approvals || []).slice(0, 300),
        runs: (archive.runs || []).slice(0, 150),
        vaultSecrets: safeVaultSecrets,
        vaultVerificationLogs: (archive.vaultVerificationLogs || []).slice(0, 60),
        phonePairings: (archive.phonePairings || []).slice(0, 10),
        pagerChallenges: (archive.pagerChallenges || []).slice(0, 50),
        extensionAdapters: (archive.extensionAdapters || []).slice(0, 30),
        extensionTasks: (archive.extensionTasks || []).slice(0, 40),
        pendingWorkspaceMutations: (archive.pendingWorkspaceMutations || []).slice(0, 30),
        holonNodes: (archive.holonNodes || []).slice(0, 80),
        holonHistory: (archive.holonHistory || []).slice(0, 20),
        holonReceipts: (archive.holonReceipts || []).slice(0, 80),
        axiomaticSyntheses: (archive.axiomaticSyntheses || []).slice(0, 25),
        scoutGuides: (archive.scoutGuides || []).slice(0, 30),
      })
    );

    const docPayload: Record<string, any> = {
      userId,
      categories: cleanArchive.categories,
      globalInventory: cleanArchive.globalInventory,
      globalManifest: cleanArchive.globalManifest,
      entities: cleanArchive.entities,
      connections: cleanArchive.connections,
      sourceDocuments: cleanArchive.sourceDocuments,
      workItems: cleanArchive.workItems,
      claimLog: cleanArchive.claimLog,
      agents: cleanArchive.agents,
      playbooks: cleanArchive.playbooks,
      approvals: cleanArchive.approvals,
      runs: cleanArchive.runs,
      vaultSecrets: cleanArchive.vaultSecrets,
      vaultVerificationLogs: cleanArchive.vaultVerificationLogs,
      phonePairings: cleanArchive.phonePairings,
      pagerChallenges: cleanArchive.pagerChallenges,
      extensionAdapters: cleanArchive.extensionAdapters,
      extensionTasks: cleanArchive.extensionTasks,
      pendingWorkspaceMutations: cleanArchive.pendingWorkspaceMutations,
      holonNodes: cleanArchive.holonNodes,
      holonHistory: cleanArchive.holonHistory,
      holonReceipts: cleanArchive.holonReceipts,
      axiomaticSyntheses: cleanArchive.axiomaticSyntheses,
      scoutGuides: cleanArchive.scoutGuides,
      updatedAt: serverTimestamp(),
    };
    if (cleanArchive.appConfig) {
      docPayload.appConfig = cleanArchive.appConfig;
    }

    await setDoc(doc(db, 'archives', userId), docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, archivePath);
  }
};

export const getRemoteArchive = async (userId: string): Promise<Archive | null> => {
  const archivePath = `archives/${userId}`;
  try {
    const snapshot = await getDoc(doc(db, 'archives', userId));
    if (snapshot.exists()) {
      const data = snapshot.data();
      return {
        categories: data.categories || [],
        globalInventory: data.globalInventory || [],
        globalManifest: data.globalManifest || '',
        entities: data.entities || [],
        connections: data.connections || [],
        sourceDocuments: data.sourceDocuments || [],
        appConfig: data.appConfig || undefined,
        generatedImages: data.generatedImages || [],
        workItems: data.workItems || [],
        claimLog: data.claimLog || [],
        agents: data.agents || [],
        playbooks: data.playbooks || [],
        approvals: data.approvals || [],
        runs: data.runs || [],
        vaultSecrets: data.vaultSecrets || [],
        vaultVerificationLogs: data.vaultVerificationLogs || [],
        phonePairings: data.phonePairings || [],
        pagerChallenges: data.pagerChallenges || [],
        extensionAdapters: data.extensionAdapters || [],
        extensionTasks: data.extensionTasks || [],
        pendingWorkspaceMutations: data.pendingWorkspaceMutations || [],
        holonNodes: data.holonNodes || [],
        holonHistory: data.holonHistory || [],
        holonReceipts: data.holonReceipts || [],
        axiomaticSyntheses: data.axiomaticSyntheses || [],
        scoutGuides: data.scoutGuides || [],
      } as Archive;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, archivePath);
    return null;
  }
};

// ============================================================================
// FIRESTORE ROSTER, CLAIMS TRANSACTION, & APPEND-ONLY RUN LEDGER
// ============================================================================

export const syncAgentRosterToFirestore = async (
  userId: string,
  agents: ThinkingAgent[]
) => {
  if (!userId) return;
  for (const agent of agents) {
    const path = `users/${userId}/agents/${agent.id}`;
    try {
      await setDoc(
        doc(db, 'users', userId, 'agents', agent.id),
        JSON.parse(JSON.stringify(agent))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }
};

export const saveSingleAgentToFirestore = async (
  userId: string,
  agent: ThinkingAgent
) => {
  if (!userId) return;
  const path = `users/${userId}/agents/${agent.id}`;
  try {
    await setDoc(
      doc(db, 'users', userId, 'agents', agent.id),
      JSON.parse(JSON.stringify(agent))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
};

export const loadAgentRosterFromFirestore = async (
  userId: string
): Promise<ThinkingAgent[]> => {
  if (!userId) return [];
  const path = `users/${userId}/agents`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'agents'));
    const list: ThinkingAgent[] = [];
    snap.forEach((d) => {
      list.push(d.data() as ThinkingAgent);
    });
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
};

/**
 * Claims use a Firestore transaction, expire after 4 hours, and record in the claim log.
 */
export const executeWorkClaimTransaction = async (params: {
  userId?: string | null;
  workItemId: string;
  agentId: string;
  agentName: string;
  action: 'CLAIM' | 'RELEASE' | 'COMPLETE';
}): Promise<{
  claimedAt: string;
  expiresAt: string;
  status: 'CLAIMED' | 'RELEASED' | 'COMPLETED';
}> => {
  const now = new Date();
  const claimedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(); // 4 hours

  if (params.userId && auth.currentUser?.uid === params.userId) {
    const claimRef = doc(db, 'users', params.userId, 'claims', params.workItemId);
    const path = `users/${params.userId}/claims/${params.workItemId}`;
    try {
      await runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(claimRef);
        if (params.action === 'CLAIM') {
          if (existingSnap.exists()) {
            const data = existingSnap.data();
            const isExpired =
              data.expiresAt && new Date(data.expiresAt).getTime() < Date.now();
            if (
              data.status === 'CLAIMED' &&
              data.agentId !== params.agentId &&
              !isExpired
            ) {
              throw new Error(
                `Work item is already claimed by ${data.agentName || data.agentId} until ${data.expiresAt}.`
              );
            }
          }
          tx.set(claimRef, {
            workItemId: params.workItemId,
            agentId: params.agentId,
            agentName: params.agentName,
            status: 'CLAIMED',
            claimedAt,
            expiresAt,
          });
        } else if (params.action === 'RELEASE') {
          tx.set(claimRef, {
            workItemId: params.workItemId,
            agentId: params.agentId,
            agentName: params.agentName,
            status: 'RELEASED',
            claimedAt,
            expiresAt: now.toISOString(),
          });
        } else if (params.action === 'COMPLETE') {
          tx.set(claimRef, {
            workItemId: params.workItemId,
            agentId: params.agentId,
            agentName: params.agentName,
            status: 'COMPLETED',
            claimedAt,
            expiresAt: now.toISOString(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  return {
    claimedAt,
    expiresAt,
    status:
      params.action === 'CLAIM'
        ? 'CLAIMED'
        : params.action === 'RELEASE'
        ? 'RELEASED'
        : 'COMPLETED',
  };
};

export const saveRunCheckpointToFirestore = async (
  userId: string | undefined | null,
  run: AgentRunRecord
) => {
  if (!userId || auth.currentUser?.uid !== userId) return;
  const path = `users/${userId}/runs/${run.id}`;
  try {
    await setDoc(
      doc(db, 'users', userId, 'runs', run.id),
      JSON.parse(
        JSON.stringify({
          id: run.id,
          agentId: run.agentId,
          agentName: run.agentName,
          role: run.role,
          model: run.model,
          workItemId: run.workItemId,
          workItemTitle: run.workItemTitle,
          entityId: run.entityId,
          state: run.state,
          successConditions: run.successConditions,
          retryCount: run.retryCount,
          totalSteps: run.totalSteps,
          totalTokens: run.totalTokens,
          startedAt: run.startedAt,
          completedAt: run.completedAt || null,
          checkpointStep: run.checkpointStep,
          blockedReason: run.blockedReason || null,
        })
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
};

export const appendLedgerEventToFirestore = async (
  userId: string | undefined | null,
  runId: string,
  event: RunLedgerEvent
) => {
  if (!userId || auth.currentUser?.uid !== userId) return;
  const path = `users/${userId}/runs/${runId}/events/${event.id}`;
  try {
    await setDoc(
      doc(db, 'users', userId, 'runs', runId, 'events', event.id),
      JSON.parse(JSON.stringify(event))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
};
