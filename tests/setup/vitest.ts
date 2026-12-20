import "@testing-library/jest-dom/vitest";

// React Testing Library act(): mark the test environment so React treats
// act() calls as expected (silences "not configured to support act" and
// keeps concurrent updates flushed deterministically).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
