/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: '<rootDir>/tests/setup/jsdom-with-fetch.cjs',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  transform: {
    '^.+\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json' }],
  },
  moduleNameMapper: {
    '\.css$': '<rootDir>/tests/setup/styleStub.cjs',
  },
  globals: { __API_URL__: '/api' },
  setupFilesAfterEnv: ['<rootDir>/tests/setup/setupTests.ts'],
  clearMocks: true,
  restoreMocks: true,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx', // bootstrap (ReactDOM.createRoot)
    '!src/**/*.d.ts',
  ],
  coverageReporters: ['text', 'text-summary', 'lcov'],
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
};
