const without = (manifest, name) => Object.fromEntries(Object.entries(manifest).filter(([key]) => key !== name));

/**
 * The manifest of each build. `src/manifest.json` is the one for Chrome, and the others only change what they must.
 * @param {Record<string, unknown>} manifest
 * @param {'chrome' | 'store' | 'firefox'} target `store` is what the stores of Chrome and Edge take
 */
export function manifestFor(manifest, target) {
  if (target === 'chrome') return manifest;
  // The key fixes the ID of the unpacked extension. Each store gives its own ID and refuses the key of another.
  const store = without(manifest, 'key');
  if (target === 'store') return store;
  return {
    ...without(store, 'minimum_chrome_version'),
    // Firefox runs the background code in a page, not in a service worker.
    background: { scripts: [manifest.background.service_worker] },
    browser_specific_settings: {
      gecko: {
        // Never change it: for Firefox's store it would be another extension, and Google's sign-in depends on it.
        id: 'roomtalk@nuncaeslupus.github.io',
        // The first one that asks for the user's consent about data by itself.
        strict_min_version: '140.0',
        // Answers go from one chatbot to another, and to the user's Google Drive.
        data_collection_permissions: { required: ['websiteContent'] },
      },
    },
  };
}
