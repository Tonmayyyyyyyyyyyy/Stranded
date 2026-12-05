// Keep the branded HTML visible while the game and its stylesheet download.
// Vite waits for the dynamically imported stylesheet before mounting the app.
void import('./main').catch(() => window.dispatchEvent(new Event('stranded-boot-error')));
