import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidEmail,
  validateEmail,
  validatePassword,
  validateTaskTitle,
} from '../src/utils/validation.ts';

describe('validation — email', () => {
  test('isValidEmail', () => {
    assert.equal(isValidEmail('stefan@example.com'), true);
    assert.equal(isValidEmail('  stefan@example.com  '), true);
    assert.equal(isValidEmail('stefan@'), false);
    assert.equal(isValidEmail('stefan.example.com'), false);
    assert.equal(isValidEmail(''), false);
  });

  test('validateEmail vraća poruke', () => {
    assert.deepEqual(validateEmail(''), { valid: false, error: 'Email is required' });
    assert.equal(validateEmail('lose').valid, false);
    assert.equal(validateEmail('lose').error, 'Please enter a valid email address');
    assert.deepEqual(validateEmail('a@b.rs'), { valid: true });
  });
});

describe('validation — šifra', () => {
  test('validatePassword', () => {
    assert.equal(validatePassword('').valid, false);
    assert.equal(validatePassword('12345').valid, false);
    assert.equal(validatePassword('12345').error, 'Password must be at least 6 characters');
    assert.deepEqual(validatePassword('123456'), { valid: true });
  });
});

describe('validation — naslov zadatka', () => {
  test('validateTaskTitle', () => {
    assert.equal(validateTaskTitle('').valid, false);
    assert.equal(validateTaskTitle('   ').valid, false);
    assert.equal(validateTaskTitle('ab').valid, false);
    assert.equal(validateTaskTitle('ab').error, 'Task title must be at least 3 characters');
    assert.deepEqual(validateTaskTitle('abc'), { valid: true });
    assert.deepEqual(validateTaskTitle('  abc  '), { valid: true });
  });
});
