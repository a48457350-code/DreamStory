/* Versioned static assets: update together with sw.js and index.html. */
window.DreamAsset = path => path + (path.includes('?') ? '&' : '?') + 'v=1.2.1';
