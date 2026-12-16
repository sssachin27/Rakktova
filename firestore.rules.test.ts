import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules includes default-deny catch-all and rules_version 2', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const collectionNames = [
    'donors',
    'hospitals',
    'requests',
    'notifications',
    'chatMessages',
    'emergencyAlerts',
    'responses',
    'networkProfiles',
  ];
  for (const name of collectionNames) {
    assert.ok(
      Object.keys(blueprint.firestore).some((p) => p.includes(`/${name}/`)),
      `Blueprint should define ${name}`
    );
    assert.ok(
      rules.includes(`match /${name}/`),
      `firestore.rules must secure collection ${name}`
    );
  }
});

test('Dirty Dozen security gates are present across user-scoped and shared emergency collections', () => {
  // 1 & 2: Email verification + owner isolation
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.auth\.uid == userId/);
  // 3: Identity integrity
  assert.match(rules, /data\.ownerId == request\.auth\.uid/);
  assert.match(rules, /incoming\(\)\.creatorId == request\.auth\.uid/);
  assert.match(rules, /data\.responderId == request\.auth\.uid/);
  assert.match(rules, /data\.userId == request\.auth\.uid/);
  // 4: Shadow / ghost field rejection via hasOnly
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /isValidEmergencyAlert\(incoming\(\), alertId\)/);
  assert.match(rules, /isValidEmergencyResponse\(incoming\(\), alertId, responseId\)/);
  assert.match(rules, /isValidNetworkProfile\(incoming\(\), profileId\)/);
  // 5: Path variable hardening
  assert.match(rules, /isValidId\(donorId\)/);
  assert.match(rules, /isValidId\(requestId\)/);
  assert.match(rules, /isValidId\(alertId\)/);
  assert.match(rules, /isValidId\(responseId\)/);
  assert.match(rules, /isValidId\(profileId\)/);
  // 6 & 7: String bounds & age 18-65 enforcement
  assert.match(rules, /data\.name\.size\(\) <= 100/);
  assert.match(rules, /data\.age >= 18 && data\.age <= 65/);
  // 8: Strict server timestamp validation
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // 9: Relational existence & atomic getAfter counter checks
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/hospitals\/\$\(incoming\(\)\.hospitalId\)\)/);
  assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\/requests\/\$\(incoming\(\)\.requestId\)\)/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/emergencyAlerts\/\$\(alertId\)\)\.data\.responsesCount/);
  // 10: Terminal state locking for fulfilled blood requests & emergency alerts
  assert.match(rules, /existing\(\)\.status == 'open'/);
  assert.match(rules, /existing\(\)\.status != 'fulfilled'/);
  assert.match(rules, /incoming\(\)\.status == 'fulfilled'/);
  // 11: Action-based increment guards (+1 only)
  assert.match(rules, /incoming\(\)\.donationCount == existing\(\)\.donationCount \+ 1/);
  assert.match(rules, /incoming\(\)\.responsesCount == existing\(\)\.responsesCount \+ 1/);
  // 12: Secure list queries checking ownership / opt-in / public broadcast flags
  assert.match(rules, /allow list: if isOwner\(userId\) && resource\.data\.ownerId == request\.auth\.uid;/);
  assert.match(rules, /resource\.data\.isPublicBroadcast == true/);
  assert.match(rules, /resource\.data\.isPublicResponse == true/);
  assert.match(rules, /resource\.data\.isOptedIn == true/);
});
