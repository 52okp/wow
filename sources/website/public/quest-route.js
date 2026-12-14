(() => {
  const page=document.querySelector('.qr-page');
  if(!page)return;
  for(const btn of page.querySelectorAll('[data-way]')){
    btn.hidden=false;
    btn.addEventListener('click',async()=>{
      try{
        await navigator.clipboard.writeText(btn.dataset.way);
        btn.textContent='已复制';
        setTimeout(()=>{btn.textContent='复制坐标'},1400);
      }catch{window.prompt('请复制此坐标命令',btn.dataset.way)}
    });
  }
  const box=page.querySelector('#qr-lightbox');
  if(!box?.showModal)return;
  box.querySelector('button').onclick=()=>box.close();
  box.addEventListener('click',event=>{if(event.target===box)box.close()});
  for(const link of page.querySelectorAll('[data-zoom]')){
    link.addEventListener('click',event=>{
      if(event.ctrlKey||event.metaKey||event.shiftKey)return;
      event.preventDefault();
      const map=link.querySelector('span').cloneNode(true);
      map.querySelector('img').loading='eager';
      box.querySelector('div').replaceChildren(map);
      box.showModal();
      box.scrollTop=0;
    });
  }
})();
