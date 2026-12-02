import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

let objectUrlId = 0;

if (!URL.createObjectURL) {
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(),
    writable: true,
  });
}
if (!URL.revokeObjectURL) {
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
    writable: true,
  });
}

beforeEach(() => {
  objectUrlId = 0;
  if (!vi.isMockFunction(URL.createObjectURL)) {
    vi.spyOn(URL, 'createObjectURL');
  }
  if (!vi.isMockFunction(URL.revokeObjectURL)) {
    vi.spyOn(URL, 'revokeObjectURL');
  }
  vi.mocked(URL.createObjectURL).mockImplementation(
    () => `blob:student-document-${++objectUrlId}`,
  );
  vi.mocked(URL.revokeObjectURL).mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
