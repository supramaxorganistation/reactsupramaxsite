// Runs before first paint (blocking script in <head>): applies the saved theme
// to avoid a flash, and on the home page starts downloading the hero image early.
// Kept as an external file so the Content-Security-Policy needs no inline hash.
(function () {
  try {
    var saved = localStorage.getItem('theme');
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }

  if (location.pathname === '/') {
    var base = 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&q=70&w=';
    var link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.setAttribute('fetchpriority', 'high');
    link.setAttribute('imagesrcset', base + '640 640w, ' + base + '1024 1024w, ' + base + '1600 1600w');
    link.setAttribute('imagesizes', '100vw');
    link.href = base + '1024';
    document.head.appendChild(link);
  }
})();
