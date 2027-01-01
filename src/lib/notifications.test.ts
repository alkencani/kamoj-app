import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createNotificationDeduper,
  getNotificationAudioStatus,
  unlockNotificationAudio,
} from './notifications.ts';

test('notification audio resumes and primes a suspended browser context on user interaction', async () => {
  let resumeCount = 0;
  let primeCount = 0;
  class MockAudioContext {
    state: 'suspended' | 'running' | 'closed' = 'suspended';
    currentTime = 0;
    destination = {};
    async resume() {
      resumeCount += 1;
      this.state = 'running';
    }
    createBuffer() {
      return {};
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() {
          primeCount += 1;
        },
      };
    }
  }

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { AudioContext: MockAudioContext },
  });
  try {
    assert.equal(await unlockNotificationAudio(), true);
    assert.equal(resumeCount, 1);
    assert.equal(primeCount, 1);
    assert.equal(getNotificationAudioStatus(), 'ready');
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow);
    } else {
      Reflect.deleteProperty(globalThis, 'window');
    }
  }
});

test('notification deduper suppresses repeated delivery IDs', () => {
  const isNew = createNotificationDeduper();
  assert.equal(isNew('notification-1'), true);
  assert.equal(isNew('notification-1'), false);
  assert.equal(isNew('notification-2'), true);
});
