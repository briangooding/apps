// Runs before the page draws, so dark mode never flashes white. Light is the default.
try { document.documentElement.dataset.theme = localStorage.getItem('investor-research:theme') || 'light'; } catch { /* light */ }
