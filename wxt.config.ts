import { defineConfig } from 'wxt';

// This file runs in Node; declared here so the app's (browser-only) types don't need Node's.
declare const process: { env: Record<string, string | undefined> };
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
    define: { __TOPICBIN_E2E__: JSON.stringify(!!process.env.TOPICBIN_E2E) },
  }),
  manifest: {
    name: 'Topicbin',
    // Also the store's summary line (at most 132 characters).
    description:
      'Save tabs into topics with notes, tags and deadlines, and close them. Pick them up later. Everything stays on your device.',
    // No install warnings: `activeTab` gives access to the current tab only when the user clicks
    // the icon, presses a Topicbin shortcut or uses its context menu. Browser tests open the popup
    // as a normal tab (no activeTab), so only their build (TOPICBIN_E2E=1) adds `tabs`.
    permissions: [
      'activeTab',
      'storage',
      'unlimitedStorage',
      'contextMenus',
      'alarms',
      ...(process.env.TOPICBIN_E2E ? ['tabs'] : []),
    ],
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+S' },
        description: 'Open the save popup',
      },
      'quick-save': {
        suggested_key: { default: 'Alt+Shift+Q' },
        description: 'Save the current tab and close it (or open it in Topicbin if already saved)',
      },
      'open-dashboard': {
        suggested_key: { default: 'Alt+Shift+D' },
        description: 'Open the Topicbin dashboard',
      },
    },
  },
});
