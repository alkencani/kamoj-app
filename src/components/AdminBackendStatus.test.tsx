import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AdminBackendStatusMessage,
  INITIAL_ADMIN_BACKEND_STATUS,
} from './AdminBackendStatus.tsx';

test('admin login starts without showing the backend-offline alert while checking', () => {
  const markup = renderToStaticMarkup(
    <AdminBackendStatusMessage status={INITIAL_ADMIN_BACKEND_STATUS} onRetry={() => {}} />
  );

  assert.match(markup, /Memeriksa koneksi backend/);
  assert.doesNotMatch(markup, /Backend API belum terdeteksi/);
  assert.doesNotMatch(markup, /Coba lagi/);
});

test('admin login offers a retry only after the backend is offline', () => {
  const markup = renderToStaticMarkup(
    <AdminBackendStatusMessage status="offline" onRetry={() => {}} />
  );

  assert.match(markup, /Backend API belum terdeteksi/);
  assert.match(markup, /Coba lagi/);
});
