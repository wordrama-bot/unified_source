import { expect, test } from 'bun:test';
import { addPlayer } from '../src/schema/player';

test('registration attribution accepts optional free text and trims whitespace', () => {
  expect(addPlayer.parse({ username: 'tester' }).registrationSource).toBeUndefined();
  expect(addPlayer.parse({ username: 'tester', registrationSource: '  TikTok / a friend  ' }).registrationSource).toBe('TikTok / a friend');
  expect(addPlayer.parse({ username: 'tester', registrationSource: '   ' }).registrationSource).toBe('');
  expect(addPlayer.safeParse({ username: 'tester', registrationSource: 'x'.repeat(250) }).success).toBe(true);
  expect(addPlayer.safeParse({ username: 'tester', registrationSource: 'x'.repeat(251) }).success).toBe(false);
  expect(addPlayer.safeParse({ username: 'tester', registrationSource: 42 }).success).toBe(false);
});
