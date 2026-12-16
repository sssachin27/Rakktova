import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractBloodGroupFromSpeech,
  extractCityFromSpeech,
  parseVoiceCommand,
} from './voiceCommands';

test('extracts all 8 main ABO+Rh blood groups from symbolic and spoken phrases', () => {
  assert.equal(extractBloodGroupFromSpeech('find O negative donors'), 'O-');
  assert.equal(extractBloodGroupFromSpeech('I need A positive blood'), 'A+');
  assert.equal(extractBloodGroupFromSpeech('AB minus urgent'), 'AB-');
  assert.equal(extractBloodGroupFromSpeech('search B+ in Pune'), 'B+');
  assert.equal(extractBloodGroupFromSpeech('zero negative blood'), 'O-');
  assert.equal(extractBloodGroupFromSpeech('a b plus'), 'AB+');
});

test('extracts rare blood types including Bombay, Rh-null, Cis-AB, and Gwada-negative', () => {
  assert.equal(extractBloodGroupFromSpeech('search Bombay blood group'), 'Bombay');
  assert.equal(extractBloodGroupFromSpeech('find golden blood donors'), 'Rh-null');
  assert.equal(extractBloodGroupFromSpeech('need rh null in Chennai'), 'Rh-null');
  assert.equal(extractBloodGroupFromSpeech('Cis AB donors'), 'Cis-AB');
  assert.equal(extractBloodGroupFromSpeech('Vel negative blood'), 'Vel-negative');
  assert.equal(extractBloodGroupFromSpeech('Gwada negative'), 'Gwada-negative');
});

test('extracts Indian cities and resolves aliases without confusing Bombay blood group', () => {
  assert.equal(extractCityFromSpeech('find O negative in Mumbai'), 'Mumbai');
  assert.equal(extractCityFromSpeech('donors near Bangalore'), 'Bengaluru');
  assert.equal(extractCityFromSpeech('filter by Pune'), 'Pune');
  assert.equal(extractCityFromSpeech('search Bombay blood group'), undefined);
  assert.equal(extractCityFromSpeech('Bombay blood in Delhi'), 'Delhi');
});

test('parses combined blood group + city + available now commands', () => {
  const action = parseVoiceCommand('Find O negative donors in Mumbai available now');
  assert.equal(action.type, 'search_blood');
  if (action.type === 'search_blood') {
    assert.equal(action.bloodGroup, 'O-');
    assert.equal(action.city, 'Mumbai');
    assert.equal(action.availableOnly, true);
  }
});

test('parses tab navigation, theme switching, eligibility, and filter reset commands', () => {
  assert.deepEqual(
    { type: parseVoiceCommand('Open hospitals').type },
    { type: 'navigate' }
  );
  const navHosp = parseVoiceCommand('Open hospitals');
  assert.equal(navHosp.type === 'navigate' && navHosp.tab, 'hospitals');

  const nav3d = parseVoiceCommand('Open 3D lab');
  assert.equal(nav3d.type === 'navigate' && nav3d.tab, 'lab3d');

  const navGroups = parseVoiceCommand('Show blood groups');
  assert.equal(navGroups.type === 'navigate' && navGroups.tab, 'groups');

  const navDonor = parseVoiceCommand('Register donor');
  assert.equal(navDonor.type === 'navigate' && navDonor.tab, 'donor');

  const dark = parseVoiceCommand('Switch to dark mode');
  assert.equal(dark.type === 'set_theme' && dark.theme, 'dark');

  const elig = parseVoiceCommand('Check my next donation eligibility');
  assert.equal(elig.type, 'open_eligibility');

  const clear = parseVoiceCommand('Clear all filters');
  assert.equal(clear.type, 'clear_filters');
});

test('routes unknown questions gracefully with original transcript preserved', () => {
  const unknown = parseVoiceCommand('How much water should I drink before donating?');
  assert.equal(unknown.type, 'unknown');
  if (unknown.type === 'unknown') {
    assert.equal(unknown.transcript, 'How much water should I drink before donating?');
  }
});
