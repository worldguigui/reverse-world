const query = new URLSearchParams(location.search);
if (['editor', 'view', 'world', 'inset'].some((key) => query.has(key))) {
  import('./main.js');
} else {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  document.title = '世界图志 · 重返未来：1999';
  const root = document.createElement('div');
  root.id = 'atlas';
  root.dataset.theme = 'dark';
  const arrival=document.querySelector('#arrival');
  document.body.replaceChildren(root,...(arrival?[arrival]:[]));
  import('./atlas/case.js')
    .then(async ({loadingCase}) => {
      const progress = loadingCase();
      progress(0, '翻开图志');
      const {start} = await import('./atlas/Reader.jsx');
      progress(8, '读取存档');
      await start(root, query);
    })
    .catch((error) => {
      document.querySelector('.atlas-case')?.remove();
      arrival?.remove();
      console.error(error);
      const home = document.createElement('a');
      home.href = '?editor';
      home.textContent = '打开编辑器';
      root.replaceChildren('无法打开图志 · ' + error.message + '  ', home);
    });
}
