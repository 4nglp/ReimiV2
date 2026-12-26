const tabs = [...document.querySelectorAll('.names [role=tab]')];
const about = [...document.querySelectorAll('.about p')];
const books = [...document.querySelectorAll('.book')];
/** Long enough to pass over a book without opening it */
const PAUSE = 90;

function open(at) {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', i === at);
    tab.tabIndex = i === at ? 0 : -1;
    about[i].classList.toggle('open', i === at);
    books[i].classList.toggle('before', i < at);
    books[i].classList.toggle('open', i === at);
    books[i].classList.toggle('after', i > at);
  });
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => open(i));
  tab.addEventListener('keydown', ({ key }) => {
    const to = {
      ArrowRight: (i + 1) % tabs.length,
      ArrowLeft: (i + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[key];
    if (to === undefined) return;
    open(to);
    tabs[to].focus();
  });
});

let timer;
books.forEach((book, i) => {
  book.addEventListener('click', () => open(i));
  book.addEventListener('pointerenter', ({ pointerType }) => {
    if (pointerType !== 'mouse') return;
    clearTimeout(timer);
    timer = setTimeout(open, PAUSE, i);
  });
  book.addEventListener('pointerleave', () => clearTimeout(timer));
});
