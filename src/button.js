'use strict';
// Puts the button beside "Copy Link". Scratch redraws that row, so it is put back when it is gone.
(() => {
  const project = () => Number(location.pathname.match(/^\/projects\/(\d+)/)?.[1]);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button action-button remix-tree-button';
  button.textContent = RemixTree.say('리믹스 트리', 'Remix Tree');
  button.addEventListener('click', () => project() && RemixTree.open(project()));
  const put = () => {
    const row = document.querySelector('.subactions .action-buttons');
    if (row && !row.contains(button)) row.append(button);
  };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      put();
    }, 200);
  }).observe(document.body, {childList: true, subtree: true});
  put();
})();
