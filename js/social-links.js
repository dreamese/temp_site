(() => {
  'use strict';
  const q=(s,node=document)=>node.querySelector(s);
  const icons={
    facebook:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 21v-8h3l.4-3H14V8.1c0-.9.3-1.5 1.6-1.5H17V3.9c-.8-.1-1.6-.2-2.4-.2-2.4 0-4.1 4.2-4.1 4.2V10H8v3h2.5v8z"/></svg>',
    messenger:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 3C6.8 3 3 6.7 3 11.6c0 2.8 1.2 5 3 6.6V21l3-1.7c.9.2 1.9.3 3 .3 5.2 0 9-3.7 9-8.1S17.2 3 12 3Z"/><path fill="currentColor" d="m6 14 5-5 3 2.5 4-2.5-5 5-3-2.5z"/></svg>',
    share:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4v5C7 9 4 13 3 20c3-4 6-6 11-6v5l7-7-7-8Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  };
  function valid(value,hosts){try{const u=new URL(String(value||''));return u.protocol==='https:'&&hosts.includes(u.hostname.toLowerCase())?u.href:'';}catch{return '';}}
  function anchor(url,label,kind,iconOnly=false){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.className='dreamese-social-link dreamese-social-'+kind;a.setAttribute('aria-label',label);a.title=label;if(icons[kind])a.insertAdjacentHTML('afterbegin',icons[kind]);if(!iconOnly)a.append(document.createTextNode(label));a.addEventListener('click',e=>e.stopPropagation());a.addEventListener('keydown',e=>e.stopPropagation());return a;}
  function apply(config){
    document.querySelectorAll('[data-dreamese-social]').forEach(n=>n.remove());
    const brand=config?.brand||{},home=!!q('#footerContact');
    const facebook=valid(brand.facebookUrl||brand.socialUrl,['facebook.com','www.facebook.com','m.facebook.com']);
    const messenger=valid(brand.messengerUrl,['m.me','www.messenger.com','messenger.com']);
    const isProject=!home&&(config.projects||[]).some(p=>{try{return new URL(p.href,location.href).pathname===location.pathname;}catch{return false;}});
    const share=isProject&&brand.facebookShareEnabled!=='off'?'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(q('meta[property="og:url"]')?.content||location.href.split(/[?#]/)[0]):'';
    function links(includeShare=false){const row=document.createElement('div');row.className='dreamese-social-row';row.dataset.dreameseSocial='links';if(facebook)row.append(anchor(facebook,'Facebook · Dreamese .ARCH','facebook'));if(messenger)row.append(anchor(messenger,'Nhắn tin tư vấn','messenger'));if(includeShare&&share)row.append(anchor(share,'Chia sẻ dự án','share'));return row;}
    if(home){const info=q('.contact-card.contact-info'),body=info&&q('.contact-card-body',info);if(body&&(facebook||messenger)){body.append(links());}}
    else {const contact=q('.project-contact')||q('#contact');if(contact&&(facebook||messenger||share))contact.append(links(true));const footer=q('footer .footer-left')||q('footer .project-footer-default')||q('footer');if(footer&&(facebook||messenger||share))footer.append(links(true));}
    const group=document.createElement('div');group.className='dreamese-social-float'+(home?' dreamese-social-home':'');group.dataset.dreameseSocial='float';
    if(share)group.append(anchor(share,'Chia sẻ dự án lên Facebook','share',true));
    if(messenger&&brand.messengerEnabled!=='off')group.append(anchor(messenger,'Nhắn tin DREAMESE qua Messenger','messenger',true));
    if(group.childElementCount)document.body.append(group);
  }
  const style=document.createElement('style');style.textContent='.dreamese-social-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-top:12px;font-family:inherit}.dreamese-social-link{display:inline-flex;align-items:center;gap:6px;color:inherit;text-decoration:none;font-family:inherit;font-size:12px;line-height:1.35}.dreamese-social-link svg{width:16px;height:16px;flex:none}.dreamese-social-link:hover,.dreamese-social-link:focus-visible{color:#f28a19}.dreamese-social-link:focus-visible{outline:2px solid #f28a19;outline-offset:3px}.dreamese-social-float{position:fixed;right:16px;bottom:20px;bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:90;display:flex;gap:8px;align-items:center}.dreamese-social-home{bottom:calc(var(--footer-h,60px) + 12px + env(safe-area-inset-bottom,0px))}.dreamese-social-float a{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;border:1px solid #b48a5a;background:#111;color:#fff;box-shadow:0 3px 12px #0004}.dreamese-social-float a:hover{color:#f28a19;border-color:#f28a19}.dreamese-social-float a svg{width:22px;height:22px}.dreamese-social-float .dreamese-social-messenger{border-color:#f28a19}.dreamese-social-row:empty{display:none}.project-contact>.dreamese-social-row{justify-content:center}.contact-info .dreamese-social-row{margin-top:8px;gap:5px 10px}.contact-info .dreamese-social-link{font-size:11px}@media(max-width:820px){.footer-contact p:nth-child(4){display:grid}.dreamese-social-float{right:10px}.dreamese-social-float a{width:40px;height:40px}.contact-info .dreamese-social-link{font-size:10px}}';document.head.append(style);
  window.DreameseSocial={apply};
  if(!q('#footerContact'))fetch('site-config.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Social config unavailable');return r.json();}).then(apply).catch(e=>console.warn('DREAMESE Social:',e));
})();
