// Silence console output from route handlers during tests.
// Errors that matter will surface as test failures, not log noise.
jest.spyOn(console, "log").mockImplementation(() => {});
jest.spyOn(console, "error").mockImplementation(() => {});

// Route unit tests mock Prisma per file and don't model parent consent. Treat every
// test user as already parent-verified (the consent logic itself is not mocked).
jest.mock("@/app/services/parent-consent.service", () => ({
  ...jest.requireActual("@/app/services/parent-consent.service"),
  checkParentConsent: async () => null,
}));

// Same for the parent "chat off" switch: in route tests chat is always on.
jest.mock("@/app/services/parent-controls.service", () => ({
  ...jest.requireActual("@/app/services/parent-controls.service"),
  chatOffByParent: async () => null,
}));
