import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOUSE_GROUP_COLOR,
  HOUSE_GROUP_DESCRIPTION,
  buildHouseGroupDoc,
  emojiForUid,
  groupMemberToHouseMember,
  houseGroupMatchesHouse,
  houseGroupNeedsSync,
  houseMembersToGroupMembers,
  houseStateToGroupInput,
  isHouseGroup,
} from '../src/groups/houseGroup.ts';
import type { Group, GroupMember } from '../src/types.ts';
import type { HouseMember, HouseState } from '../src/house/types.ts';

const HOUSE_ID = 'house-1';

function baseState(over: Partial<HouseState> = {}): HouseState {
  return {
    house: { name: 'Stan na Vračaru', inviteCode: 'K3H9XA' },
    members: [
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'host' },
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' },
    ],
    currentUserId: 'marko',
    tasks: [],
    shifts: [],
    availability: [],
    list: [],
    shoppingTurnMemberId: 'marko',
    inShoppingBy: null,
    inShoppingAt: null,
    expenses: [],
    settlements: [],
    ...over,
  };
}

function existingGroup(over: Partial<Group> = {}): Group {
  return {
    id: HOUSE_ID,
    name: 'Stan na Vračaru',
    description: HOUSE_GROUP_DESCRIPTION,
    joinCode: 'K3H9XA',
    createdBy: 'ana',
    members: [
      {
        uid: 'ana',
        displayName: 'Ana',
        email: 'ana@example.com',
        photoURL: 'https://example.com/ana.jpg',
        role: 'admin',
        joinedAt: '2026-01-01T10:00:00.000Z',
        emoji: '🦩',
      },
      {
        uid: 'marko',
        displayName: 'Marko',
        email: 'marko@example.com',
        photoURL: '',
        role: 'member',
        joinedAt: '2026-01-02T10:00:00.000Z',
        emoji: '🐻',
      },
    ],
    memberUids: ['ana', 'marko'],
    createdAt: '2026-01-01T10:00:00.000Z',
    color: HOUSE_GROUP_COLOR,
    type: 'house',
    houseId: HOUSE_ID,
    ...over,
  };
}

describe('groups/houseGroup — identifikacija', () => {
  test('isHouseGroup prepoznaje samo type house; legacy bez tipa je obična grupa', () => {
    assert.equal(isHouseGroup({ type: 'house' }), true);
    assert.equal(isHouseGroup({ type: 'group' }), false);
    assert.equal(isHouseGroup({ type: undefined }), false);
    assert.equal(isHouseGroup(null), false);
  });

  test('houseGroupMatchesHouse traži type house i poklapanje houseId ili id-a', () => {
    const g = existingGroup();
    assert.equal(houseGroupMatchesHouse(g, HOUSE_ID), true);
    assert.equal(houseGroupMatchesHouse({ ...g, houseId: undefined }, HOUSE_ID), true); // id === houseId
    assert.equal(houseGroupMatchesHouse(g, 'druga-kuca'), false);
    assert.equal(houseGroupMatchesHouse(g, null), false);
    assert.equal(houseGroupMatchesHouse({ ...g, type: 'group' }, HOUSE_ID), false);
  });

  test('emojiForUid je deterministički i stabilan', () => {
    const a1 = emojiForUid('uid-123');
    const a2 = emojiForUid('uid-123');
    assert.equal(a1, a2);
    assert.ok(a1.length > 0);
    assert.equal(emojiForUid(''), emojiForUid(''));
  });
});

describe('groups/houseGroup — kuća → grupa', () => {
  test('buildHouseGroupDoc mapira hosta u admina, member u membera, id = houseId', () => {
    const g = buildHouseGroupDoc(houseStateToGroupInput(HOUSE_ID, baseState()));
    assert.equal(g.id, HOUSE_ID);
    assert.equal(g.type, 'house');
    assert.equal(g.houseId, HOUSE_ID);
    assert.equal(g.name, 'Stan na Vračaru');
    assert.equal(g.joinCode, 'K3H9XA');
    assert.equal(g.createdBy, 'ana');
    assert.equal(g.color, HOUSE_GROUP_COLOR);
    assert.equal(g.description, HOUSE_GROUP_DESCRIPTION);
    assert.deepEqual(g.memberUids, ['ana', 'marko']);
    assert.equal(g.members.length, 2);
    assert.equal(g.members[0].role, 'admin');
    assert.equal(g.members[0].emoji, '🦩');
    assert.equal(g.members[1].role, 'member');
    assert.equal(g.members[1].emoji, '🐻');
  });

  test('prazno ime kuće pada na "Naša kuća"; bez hosta createdBy je currentUserId', () => {
    const state = baseState({
      house: { name: '   ', inviteCode: 'ABC123' },
      members: [{ id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' }],
      currentUserId: 'marko',
    });
    const g = buildHouseGroupDoc(houseStateToGroupInput(HOUSE_ID, state));
    assert.equal(g.name, 'Naša kuća');
    assert.equal(g.createdBy, 'marko');
    assert.equal(g.members[0].role, 'member');
  });

  test('postojeći group dokument čuva email/photoURL/joinedAt/createdAt/color/createdBy', () => {
    const existing = existingGroup();
    const g = buildHouseGroupDoc(
      houseStateToGroupInput(HOUSE_ID, baseState(), { existing }),
    );
    assert.equal(g.createdAt, existing.createdAt);
    assert.equal(g.createdBy, 'ana');
    assert.equal(g.color, existing.color);
    assert.equal(g.members[0].email, 'ana@example.com');
    assert.equal(g.members[0].photoURL, 'https://example.com/ana.jpg');
    assert.equal(g.members[0].joinedAt, '2026-01-01T10:00:00.000Z');
    assert.equal(g.members[1].email, 'marko@example.com');
    assert.equal(g.members[1].joinedAt, '2026-01-02T10:00:00.000Z');
  });

  test('novi član iz kuće dobija prazan email i svež joinedAt', () => {
    const existing = existingGroup();
    const state = baseState({
      members: [
        { id: 'ana', name: 'Ana', emoji: '🦩', role: 'host' },
        { id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' },
        { id: 'jelena', name: 'Jelena', emoji: '🐱', role: 'member' },
      ],
    });
    const g = buildHouseGroupDoc(
      houseStateToGroupInput(HOUSE_ID, state, { existing }),
    );
    assert.deepEqual(g.memberUids, ['ana', 'marko', 'jelena']);
    const jelena = g.members[2];
    assert.equal(jelena.email, '');
    assert.equal(jelena.emoji, '🐱');
    assert.ok(jelena.joinedAt);
    assert.equal(g.members[0].joinedAt, '2026-01-01T10:00:00.000Z');
  });

  test('houseMembersToGroupMembers čuva podatke postojećih članova po uid-u', () => {
    const existingMembers: GroupMember[] = existingGroup().members;
    const members: HouseMember[] = [
      { id: 'marko', name: 'Marko', emoji: '🐻', role: 'member' },
      { id: 'ana', name: 'Ana', emoji: '🦩', role: 'host' },
    ];
    const mapped = houseMembersToGroupMembers(members, existingMembers);
    assert.equal(mapped[0].email, 'marko@example.com');
    assert.equal(mapped[1].role, 'admin');
    assert.equal(mapped[1].email, 'ana@example.com');
  });
});

describe('groups/houseGroup — sync detekcija', () => {
  test('houseGroupNeedsSync: bez postojećeg dokumenta uvek treba sync', () => {
    const desired = buildHouseGroupDoc(houseStateToGroupInput(HOUSE_ID, baseState()));
    assert.equal(houseGroupNeedsSync(undefined, desired), true);
    assert.equal(houseGroupNeedsSync(null, desired), true);
  });

  test('houseGroupNeedsSync: isti dokument ne treba sync', () => {
    const existing = existingGroup();
    const desired = buildHouseGroupDoc(
      houseStateToGroupInput(HOUSE_ID, baseState(), { existing }),
    );
    assert.equal(houseGroupNeedsSync(existing, desired), false);
  });

  test('houseGroupNeedsSync: promena imena, koda, člana ili emojija traži sync', () => {
    const existing = existingGroup();
    const desiredBase = () => buildHouseGroupDoc(
      houseStateToGroupInput(HOUSE_ID, baseState(), { existing }),
    );
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), name: 'Novo ime' }), true);
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), joinCode: 'ZZZ999' }), true);
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), description: 'Opis' }), true);
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), color: '#000000' }), true);
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), type: 'group' }), true);
    assert.equal(houseGroupNeedsSync(existing, { ...desiredBase(), houseId: 'x' }), true);

    const fewerMembers = { ...desiredBase(), members: [existing.members[0]], memberUids: ['ana'] };
    assert.equal(houseGroupNeedsSync(existing, fewerMembers), true);

    const renamedMember = desiredBase();
    renamedMember.members = [
      { ...renamedMember.members[0], displayName: 'Ana Marija' },
      renamedMember.members[1],
    ];
    assert.equal(houseGroupNeedsSync(existing, renamedMember), true);

    const newEmoji = desiredBase();
    newEmoji.members = [
      { ...newEmoji.members[0], emoji: '🦊' },
      newEmoji.members[1],
    ];
    assert.equal(houseGroupNeedsSync(existing, newEmoji), true);
  });
});

describe('groups/houseGroup — grupa → kuća', () => {
  test('groupMemberToHouseMember mapira uid/ime/emoji i role', () => {
    const member: GroupMember = {
      uid: 'jelena',
      displayName: 'Jelena',
      email: 'jelena@example.com',
      role: 'member',
      joinedAt: '2026-02-01T00:00:00.000Z',
    };
    const hm = groupMemberToHouseMember(member);
    assert.equal(hm.id, 'jelena');
    assert.equal(hm.name, 'Jelena');
    assert.equal(hm.role, 'member');
    assert.equal(hm.emoji, emojiForUid('jelena'));

    const withEmoji = groupMemberToHouseMember({ ...member, emoji: '🐱', role: 'admin' });
    assert.equal(withEmoji.emoji, '🐱');
    assert.equal(withEmoji.role, 'host');
  });

  test('groupMemberToHouseMember bez imena koristi deo emaila pre @', () => {
    const hm = groupMemberToHouseMember({
      uid: 'u1',
      displayName: '',
      email: 'pera@example.com',
      role: 'member',
      joinedAt: '2026-02-01T00:00:00.000Z',
    });
    assert.equal(hm.name, 'pera');
  });
});
