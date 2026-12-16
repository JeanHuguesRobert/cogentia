const allowedHosts = new Set(['www.facebook.com','facebook.com']);
export function validLoadedPosts(input) {
  try {
    const u = new URL(input.expected_url);
    return u.protocol === 'https:' && allowedHosts.has(u.hostname) && !u.port &&
      !u.username && !u.password && u.pathname !== '/' &&
      !/^\/(messages|marketplace|groups|settings|login|checkpoint|notifications|me)(\/|$)/i.test(u.pathname) &&
      typeof input.browser_instance_id === 'string' && input.browser_instance_id.length > 0;
  } catch { return false; }
}

function collectLoadedPosts(expected, limit) {
  if (location.href !== expected) return { matched:false };
  const main = document.querySelector('[role="main"],main');
  if (!main) return { matched:true, posts:[], truncated:false };
  const nodes = main.querySelectorAll('[data-ad-preview="message"],[data-ad-comet-preview="message"]');
  const posts = [];
  let remaining = limit;
  for (const node of Array.from(nodes).slice(0,40)) {
    if (node.getClientRects().length === 0) continue;
    const article = node.closest('[role="article"],article');
    const text = (node.innerText || '').trim();
    if (!text || !remaining || posts.some(p=>p.text===text)) continue;
    let url = null;
    let date = null;
    for (const a of Array.from(article?.querySelectorAll('a[href]') || []).slice(0,60)) {
      if (a.getClientRects().length === 0) continue;
      try {
        const u = new URL(a.href);
        if (u.origin !== location.origin) continue;
        if (/\/posts\/[^/]+\/?$/.test(u.pathname)) url = u.origin + u.pathname;
        else if (/^\/(permalink|story)\.php$/.test(u.pathname) && u.searchParams.has('story_fbid') && u.searchParams.has('id')) {
          const s = new URLSearchParams({story_fbid:u.searchParams.get('story_fbid'),id:u.searchParams.get('id')});
          url = u.origin + u.pathname + '?' + s;
        }
        if (url) {
          date = (a.querySelector('time')?.getAttribute('datetime') || a.innerText || '').trim().slice(0,100) || null;
          break;
        }
      } catch {}
    }
    const bounded = text.slice(0,remaining);
    posts.push({ text:bounded,url,date,truncated:bounded.length<text.length });
    remaining -= bounded.length;
  }
  return { matched:true,posts,truncated:remaining===0||nodes.length>40 };
}

export function compileLoadedPosts(expected, limit) {
  return '(' + collectLoadedPosts.toString() + ')(' + JSON.stringify(expected) + ',' + limit + ')';
}
