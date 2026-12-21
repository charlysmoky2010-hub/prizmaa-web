import { join } from "node:path";
import { unlinkSync, existsSync } from "node:fs";

const testDbPath = join(process.cwd(), "data", "prizmaa-test-sandbox.sqlite");
process.env.PRIZMAA_DB_PATH = testDbPath;

if (existsSync(testDbPath)) {
  try { unlinkSync(testDbPath); } catch {}
}

const {DatabaseSync} = await import("node:sqlite");
const store = await import("../lib/prizmaa/store.ts");

console.log("=== PRIZMAA AUTOMATED INTEGRATION TEST SUITE ===");

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    failed++;
    console.error(`❌ FAIL: ${message}`);
    throw new Error(message);
  } else {
    passed++;
    console.log(`✅ PASS: ${message}`);
  }
}

try {
  // Test 1: Age validation (<18 must fail)
  try {
    store.register({
      handle: "underage_test",
      nickname: "Young",
      password: "valid_password_12345",
      age: 17,
      adult: false,
      acceptRules: true
    });
    assert(false, "Registration under 18 should throw ApiError");
  } catch (e) {
    assert(e.code === "INVALID_REGISTRATION", "Registration under 18 rejected with INVALID_REGISTRATION");
  }

  // Test 2: User A registration
  const tokenA = store.register({
    handle: "denis_berlin",
    nickname: "Denis",
    password: "secure_password_denis_2026",
    age: 28,
    adult: true,
    acceptRules: true
  });
  assert(typeof tokenA === "string" && tokenA.length > 20, "User A registered and received session token");

  const userA = store.currentUser(tokenA);
  assert(userA !== null, "User A session resolves to member ID");

  // Test 3: User B registration
  const tokenB = store.register({
    handle: "alex_koeln",
    nickname: "Alex",
    password: "secure_password_alex_2026",
    age: 31,
    adult: true,
    acceptRules: true
  });
  const userB = store.currentUser(tokenB);
  assert(userB !== null, "User B registered and session resolves");

  // Test 4: Profile setup with Avatar, Role & Tags
  store.setProfile(userA, {
    nickname: "Denis B.",
    age: 28,
    city: "Berlin",
    intent: "Dating",
    bio: "Art and architecture lover.",
    visible: true,
    avatar_color: "emerald",
    avatar_icon: "star",
    role: "Vers",
    tags: "Art,Design,Coffee"
  });
  const profileA = store.self(userA);
  assert(profileA.nickname === "Denis B." && profileA.visible === 1, "User A profile updated and marked visible");
  assert(profileA.avatar_color === "emerald" && profileA.avatar_icon === "star", "User A avatar attributes saved");
  assert(profileA.role === "Vers" && profileA.tags === "Art,Design,Coffee", "User A role and tags saved");

  store.setProfile(userB, {
    nickname: "Alex K.",
    age: 31,
    city: "Köln",
    intent: "Dating",
    bio: "Design researcher in Rheinland.",
    visible: true,
    avatar_color: "rose",
    avatar_icon: "prism",
    role: "Top",
    tags: "Design,Tech,Travel"
  });
  const profileB = store.self(userB);
  assert(profileB.nickname === "Alex K." && profileB.visible === 1, "User B profile updated and marked visible");

  // Test 5: Discovery (people) & Filtering
  const discoverA = store.people(userA);
  assert(discoverA.length === 1 && discoverA[0].id === userB, "User A sees User B in discovery, but not self");
  assert(discoverA[0].avatar_color === "rose" && discoverA[0].role === "Top", "Discovery payload includes avatar & role");

  // Tag filter test
  const filteredByTag = store.people(userA, { tag: "Tech" });
  assert(filteredByTag.length === 1 && filteredByTag[0].id === userB, "Filter by tag 'Tech' finds User B");

  const filteredByMismatchTag = store.people(userA, { tag: "Nightlife" });
  assert(filteredByMismatchTag.length === 0, "Filter by missing tag returns 0");

  // Search query test
  const searchedByCity = store.people(userA, { search: "Köln" });
  assert(searchedByCity.length === 1, "Search by city 'Köln' finds User B");

  // Test 6: One-sided like (no match yet)
  const likeResult1 = store.like(userA, userB);
  assert(likeResult1.liked === true && likeResult1.mutual === false, "User A likes User B: like recorded, not mutual yet");
  assert(store.isMatch(userA, userB) === false, "isMatch returns false before reciprocal like");

  // Test 7: Unauthorized chat attempt (must fail without mutual match)
  try {
    store.send(userA, userB, "Hey, can you read this?");
    assert(false, "Sending message without mutual match must fail");
  } catch (e) {
    assert(e.code === "MATCH_REQUIRED", "Premature message blocked with MATCH_REQUIRED");
  }

  // Test 8: Reciprocal like -> Mutual Match unlocked!
  const likeResult2 = store.like(userB, userA);
  assert(likeResult2.liked === true && likeResult2.mutual === true, "User B likes User A: mutual match created!");
  assert(store.isMatch(userA, userB) === true, "isMatch returns true for both users");

  const matchesA = store.matches(userA);
  assert(matchesA.length === 1 && matchesA[0].id === userB, "Matches list for User A contains User B");

  // Test 9: Private bidirectional messaging & Read receipts
  const msg1 = store.send(userA, userB, "Hi Alex! Love your profile.");
  assert(typeof msg1.id === "string" && msg1.body === "Hi Alex! Love your profile.", "User A sent message to User B");

  // User B's match list should now show 1 unread message from User A
  const matchesBBeforeRead = store.matches(userB);
  assert(matchesBBeforeRead[0].unread_count === 1, "User B sees 1 unread message in matches list");

  // User B opens chat with User A -> marks messages as read
  const threadB = store.chat(userB, userA);
  assert(threadB.length === 1, "User B reads chat thread");

  // User B's unread count is now 0
  const matchesBAfterRead = store.matches(userB);
  assert(matchesBAfterRead[0].unread_count === 0, "User B unread count cleared after opening chat");

  const msg2 = store.send(userB, userA, "Hi Denis! Great to connect.");
  assert(typeof msg2.id === "string", "User B replied to User A");

  const threadA = store.chat(userA, userB);
  assert(threadA.length === 2, "Chat thread contains both messages in chronological order");

  // Test 9.5: Monetization & "Who Liked Me" Paywall (Tinder Gold/Grindr model)
  const tokenD = store.register({
    handle: "marcus_munich",
    nickname: "Marcus",
    password: "secure_password_marcus_2026",
    age: 29,
    adult: true,
    acceptRules: true
  });
  const userD = store.currentUser(tokenD);
  store.setProfile(userD, { nickname: "Marcus M.", age: 29, city: "München", intent: "Hookup", bio: "Visiting Berlin next week.", visible: true });
  store.like(userD, userA);

  const whoLikedFree = store.whoLikedMe(userA);
  assert(whoLikedFree.locked === true && whoLikedFree.count === 1 && whoLikedFree.people.length === 0, "Free user sees locked count without revealing identities");

  store.upgradeVip(userA, true);
  const whoLikedVip = store.whoLikedMe(userA);
  assert(whoLikedVip.locked === false && whoLikedVip.count === 1 && whoLikedVip.people.length === 1 && whoLikedVip.people[0].id === userD, "VIP user unlocks full list of admirers for 1-click matching");

  // Test 10: GDPR Data Export
  const exportA = store.exportData(userA);
  assert(exportA.profile.handle === "denis_berlin", "Export contains correct profile handle");
  assert(exportA.profile.is_vip === 1, "Export records active VIP status");
  assert(exportA.matches_count === 1, "Export contains matches count");
  assert(exportA.messages.length === 2, "Export contains complete chat history");

  // A busy conversation must show the newest messages, including timestamp ties.
  for (let i = 0; i < 101; i++) store.send(userA, userB, "burst-" + i);
  const recent = store.chat(userB, userA);
  assert(recent.length === 100 && recent.every((m,i) => m.body === "burst-" + (i+1)),
    "Latest 100 messages arrive in send order");
  assert(recent.every(m => m.read_at), "Returned incoming messages have read receipts");
  assert(store.matches(userB)[0].unread_count === 1, "Offscreen message stays unread");
  store.chat(userB, userA);
  assert(store.matches(userB)[0].unread_count === 1, "Polling preserves offscreen unread messages");

  const older = store.chat(userB,userA,recent[0].id);
  assert(older.length === 3 && older.at(-1).body === "burst-0", "Older page excludes cursor without skipping messages");
  assert(store.matches(userB)[0].unread_count === 0, "Opening the older page clears remaining receipts");
  assert(store.chat(userB,userA,older[0].id).length === 0, "History ends at the first message");
  let rejected = false;
  try { store.chat(userB,userA,userD); } catch (e) { rejected = e.code === "INVALID_CURSOR"; }
  assert(rejected, "Unknown cursor is rejected");

  const expectNoChat = (a,b) => {
    for (const action of [() => store.chat(a,b), () => store.send(a,b,"blocked")]) {
      let denied = false;
      try { action(); } catch (e) { denied = e.code === "MATCH_REQUIRED"; }
      assert(denied, "Both reading and writing require current consent");
    }
  };
  store.like(userB, userA);
  expectNoChat(userA,userB);
  expectNoChat(userB,userA);
  assert(store.like(userB,userA).mutual, "Renewed mutual consent restores the match");

  // Test 11: Safety & Blocking
  store.block(userA, userB);
  assert(store.isMatch(userA, userB) === false, "Block immediately breaks mutual match");

  expectNoChat(userB,userA);
  expectNoChat(userA,userB);
  const discoverAfterBlock = store.people(userA);
  assert(!discoverAfterBlock.some(p => p.id === userB), "Blocked user immediately removed from discovery");

  try {
    store.send(userA, userB, "Are you there?");
    assert(false, "Message after block must fail");
  } catch (e) {
    assert(e.code === "MATCH_REQUIRED", "Messaging blocked after block action");
  }

  // Test 12: Safety & Reporting
  const tokenC = store.register({
    handle: "troll_user",
    nickname: "Troll",
    password: "password_troll_123",
    age: 24,
    adult: true,
    acceptRules: true
  });
  const userC = store.currentUser(tokenC);
  store.setProfile(userC, {
    nickname: "Troll",
    age: 24,
    city: "Nowhere",
    intent: "Flirting",
    bio: "Spam bio",
    visible: true
  });

  const reportResult = store.report(userA, userC, "Harassment");
  assert(reportResult.blocked === true, "Reporting user automatically triggers block");

  // A report creates a durable allegation and revokes contact atomically, without suspending the other account.
  const audit = new DatabaseSync(testDbPath);
  try {
    assert(audit.prepare("SELECT reason FROM reports WHERE id=?").get(reportResult.reportId)?.reason === "Harassment", "Report returns a stored receipt");
    for (const reason of ["Discrimination","Outing or threat of outing","Blackmail or extortion","Threats or stalking"]) {
      const result = store.report(userA,userC,reason);
      assert(result.blocked && audit.prepare("SELECT reason FROM reports WHERE id=?").get(result.reportId)?.reason === reason, "Rights allegation recorded: " + reason);
    }
    assert(!!store.self(userC), "An allegation alone does not suspend or delete an account");
    expectNoChat(userA,userC);
    expectNoChat(userC,userA);
    let rejectedReason=false;
    try{store.report(userA,userC,"invented reason");}catch(e){rejectedReason=e.code==="INVALID_REASON";}
    assert(rejectedReason,"Unrecognized allegation rejected");
    // Simulate a database failure while applying the block; a report must not partially commit.
    audit.exec("CREATE TRIGGER test_fail_block BEFORE INSERT ON blocks BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;");
    const countBefore = audit.prepare("SELECT COUNT(*) AS n FROM reports").get().n;
    let failedBlock=false;
    try{store.report(userD,userC,"Discrimination");}catch{failedBlock=true;}
    assert(failedBlock && audit.prepare("SELECT COUNT(*) AS n FROM reports").get().n===countBefore,"Failed block rolls back the report");
    assert(!audit.prepare("SELECT 1 FROM blocks WHERE from_id=? AND to_id=?").get(userD,userC),"Failed block leaves no partial record");
    audit.exec("DROP TRIGGER test_fail_block;");
  } finally {audit.close();}

  // Test 13: Complete Account Deletion (GDPR / self-erasure)
  const eraseResult = store.erase(userC);
  assert(eraseResult.deleted === true, "Account erase returns deleted: true");
  assert(store.self(userC) === undefined, "Erased user completely deleted from database");

  console.log("\n=========================================");
  console.log(`🎉 ALL TESTS PASSED! (${passed}/${passed})`);
  console.log("=========================================\n");

} catch (err) {
  console.error("Test execution failed:", err);
  process.exit(1);
} finally {
  if (existsSync(testDbPath)) {
    try { unlinkSync(testDbPath); } catch {}
  }
}
