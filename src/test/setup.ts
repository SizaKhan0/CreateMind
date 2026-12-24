import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrollIntoView — used by chat auto-scroll.
Element.prototype.scrollIntoView = () => {};
