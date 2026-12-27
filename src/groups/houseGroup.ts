/**
 * DoIT — Kuća ↔ Grupe: čista logika za "kuću kao grupu" (type: 'house').
 *
 * Cloud kuća (`houses/{houseId}`) je izvor istine za rotaciju, listu, troškove.
 * U `groups/{houseId}` živi ogledalo sa `type: 'house'` i `houseId`, da bi
 * postojeća Group/GroupTask infrastruktura (lista grupa, subscription po
 * memberUids, zadaci grupe) videla kuću bez drugog izvora istine.
 *
 * Modul nema Firestore zavisnosti — sve funkcije su čiste i testiraju se.
 */
import type { Group, GroupMember, GroupType } from '../types';
import type { HouseMember, HouseState } from '../house/types';

export const HOUSE_GROUP_TYPE: GroupType = 'house';
export const HOUSE_GROUP_COLOR = '#7f9c78';
export const HOUSE_GROUP_DESCRIPTION = 'Kuća — rotacija, lista za kupovinu i troškovi';

const EMOJI_POOL = ['🦩', '🐻', '🐱', '🦊', '🦉', '🐸', '🦁', '🐼', '🐧', '🐨', '🐯', '🐰'];

/** deterministički emoji iz uid-a — svaki član dobija svoj */
export function emojiForUid(uid: string): string {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return EMOJI_POOL[h % EMOJI_POOL.length];
}

export function isHouseGroup(group: Pick<Group, 'type'> | null | undefined): boolean {
  return group?.type === HOUSE_GROUP_TYPE;
}

/** da li je ova grupa ogledalo baš ove cloud kuće */
export function houseGroupMatchesHouse(
  group: Pick<Group, 'type' | 'houseId' | 'id'> | null | undefined,
  houseId: string | null | undefined,
): boolean {
  if (!houseId || !group || !isHouseGroup(group)) return false;
  return group.houseId === houseId || group.id === houseId;
}

/** kuća → grupa: host je admin, ostali member; email/photoURL/joinedAt se čuvaju iz postojećeg dokumenta */
export function houseMemberToGroupMember(
  member: HouseMember,
  existing?: GroupMember,
  joinedAt?: string,
): GroupMember {
  return {
    uid: member.id,
    displayName: member.name,
    email: existing?.email ?? '',
    photoURL: existing?.photoURL ?? '',
    role: member.role === 'host' ? 'admin' : 'member',
    joinedAt: existing?.joinedAt ?? joinedAt ?? new Date().toISOString(),
    emoji: member.emoji,
  };
}

export function houseMembersToGroupMembers(
  members: HouseMember[],
  existingMembers: GroupMember[] = [],
  joinedAt?: string,
): GroupMember[] {
  return members.map((m) =>
    houseMemberToGroupMember(m, existingMembers.find((e) => e.uid === m.id), joinedAt),
  );
}

/** grupa → kuća: za člana koji ulazi preko join koda grupe */
export function groupMemberToHouseMember(member: GroupMember): HouseMember {
  return {
    id: member.uid,
    name: member.displayName || member.email.split('@')[0] || 'Korisnik',
    emoji: member.emoji || emojiForUid(member.uid),
    role: member.role === 'admin' ? 'host' : 'member',
  };
}

export interface BuildHouseGroupInput {
  houseId: string;
  houseName: string;
  inviteCode: string;
  members: HouseMember[];
  existing?: Group;
  createdBy?: string;
  createdAt?: string;
  description?: string;
  color?: string;
}

/** sastavi group dokument (id = houseId) iz stanja kuće */
export function buildHouseGroupDoc(input: BuildHouseGroupInput): Group {
  const existing = input.existing;
  const now = new Date().toISOString();
  const members = houseMembersToGroupMembers(input.members, existing?.members ?? []);
  return {
    id: input.houseId,
    name: input.houseName.trim() || 'Naša kuća',
    description: input.description ?? existing?.description ?? HOUSE_GROUP_DESCRIPTION,
    joinCode: input.inviteCode,
    createdBy: existing?.createdBy ?? input.createdBy ?? input.members[0]?.id ?? '',
    members,
    memberUids: members.map((m) => m.uid),
    createdAt: existing?.createdAt ?? input.createdAt ?? now,
    color: input.color ?? existing?.color ?? HOUSE_GROUP_COLOR,
    type: HOUSE_GROUP_TYPE,
    houseId: input.houseId,
  };
}

export function houseStateToGroupInput(
  houseId: string,
  state: HouseState,
  opts: { existing?: Group; createdBy?: string; createdAt?: string } = {},
): BuildHouseGroupInput {
  const host = state.members.find((m) => m.role === 'host');
  return {
    houseId,
    houseName: state.house.name,
    inviteCode: state.house.inviteCode,
    members: state.members,
    existing: opts.existing,
    createdBy: host?.id ?? opts.createdBy ?? state.currentUserId,
    createdAt: opts.createdAt,
  };
}

function memberShape(m: GroupMember): string {
  return `${m.uid}|${m.displayName}|${m.email}|${m.role}|${m.emoji ?? ''}|${m.photoURL ?? ''}`;
}

/** da li je postojeći group dokument zastareo u odnosu na željeno stanje */
export function houseGroupNeedsSync(existing: Group | undefined | null, desired: Group): boolean {
  if (!existing) return true;
  return (
    existing.type !== desired.type ||
    existing.houseId !== desired.houseId ||
    existing.name !== desired.name ||
    existing.description !== desired.description ||
    existing.joinCode !== desired.joinCode ||
    existing.createdBy !== desired.createdBy ||
    existing.color !== desired.color ||
    existing.createdAt !== desired.createdAt ||
    (existing.memberUids ?? []).join(',') !== (desired.memberUids ?? []).join(',') ||
    existing.members.length !== desired.members.length ||
    existing.members.some((m, i) => memberShape(m) !== memberShape(desired.members[i]))
  );
}
