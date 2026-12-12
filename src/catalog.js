// Layouts change the model and collision graph, so navigate to a fresh document.
// Style changes reuse the same shell and cameras. A fragment works with file:// history too.
export function selectedStyle(layout,url) {
  const id=new URLSearchParams(url.hash.slice(1)).get('style')??url.searchParams.get('style');
  return layout.styles.includes(id)?id:layout.styles[0];
}

export function layoutLink(layout,style,href) {
  const url=new URL(href);
  url.searchParams.set('layout',layout.id);
  url.searchParams.delete('style');
  url.hash=new URLSearchParams({style:layout.styles.includes(style)?style:layout.styles[0]});
  return url.href;
}
