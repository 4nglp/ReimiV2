/** The logo has drawn itself by then, in `index.ejs` */
const DRAWN = 950;
const LEAVES = 900;
/** For fonts, and for the app to have a free moment */
const MAX_WAIT = 1500;

const pause = (time: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, time);
  });

/** Opens the app through the logo, once it is drawn and the app is behind it */
export default async function leaveSplash() {
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.leaving) return;
  splash.dataset.leaving = 'soon';
  await Promise.all([
    pause(DRAWN - performance.now()),
    // Or the text would change its font in full view.
    Promise.race([document.fonts.ready, pause(MAX_WAIT)]),
  ]);
  await new Promise((resolve) => {
    requestIdleCallback(resolve, { timeout: MAX_WAIT });
  });
  // As much as its triangle grows: from 5.9px around its middle to 75vmax
  const zoom = (Math.max(window.innerWidth, window.innerHeight) * 0.75) / 5.9;
  splash.style.setProperty('--zoom', String(zoom));
  splash.dataset.leaving = 'now';
  // Not `animationend`, which never comes while the window is hidden.
  await pause(LEAVES);
  splash.remove();
}
