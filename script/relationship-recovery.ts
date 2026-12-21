import { createHash } from 'node:crypto';
import { Timestamp } from 'firebase/firestore';
import { validId } from '../domain/banks';

type ConsentEvidence = { uid: string; evidence: string; acceptedAt: string };
type RecoveryApproval = { sourceHash: string; parties: [ConsentEvidence, ConsentEvidence] };

// Input is an operator-approved record of independent proof. The old Firestore
// documents can support review, but never act as the proof on their own.
export function prepareRecoveredRelationship(approval: RecoveryApproval, sourceHash: string) {
  if (!/^[a-f0-9]{64}$/.test(sourceHash) || approval.sourceHash !== sourceHash || approval.parties.length !== 2)
    throw Error('relationship-recovery/evidence-mismatch');
  const parties = [...approval.parties].sort((a, b) => Date.parse(a.acceptedAt) - Date.parse(b.acceptedAt));
  const [sender, recipient] = parties;
  const members = [sender.uid, recipient.uid].sort();
  const dates = parties.map(party => Date.parse(party.acceptedAt));
  if (members[0] === members[1] || !parties.every((party, i) => validId(party.uid) &&
    typeof party.evidence === 'string' && party.evidence.trim().length >= 12 &&
    Number.isFinite(dates[i]) && dates[i] <= Date.now()) ||
    dates[1] - dates[0] >= 7 * 24 * 60 * 60 * 1000) throw Error('relationship-recovery/invalid-approval');
  const [first, second] = members;
  const operationId = createHash('sha256').update(JSON.stringify([sourceHash, members])).digest('hex');
  return {
    path: `financialUserLinks/${first}:${second}`,
    record: {
      schemaVersion: 1, participants: members, senderId: sender.uid, senderName: sender.uid,
      recipientName: recipient.uid, status: 'linked', revision: 2, inviteId: operationId,
      createdAt: Timestamp.fromMillis(dates[0]), acceptedAt: Timestamp.fromMillis(dates[1]), updatedAt: Timestamp.fromMillis(dates[1]),
      lastActorId: recipient.uid, lastOperationId: operationId,
    },
  };
}
