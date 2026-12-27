/* ---------- exports ---------- */
let DL=null;
(async()=>{try{DL=window.claude&&typeof window.claude.use==='function'?await window.claude.use('downloads'):null;}catch(e){DL=null;}})();
async function offer(filename,data){
  if(DL){try{await DL.save({filename,data});toast('Saved '+filename);return;}catch(e){if(e&&e.code==='declined'){toast('Save cancelled');return;}if(e&&e.code==='rate_limited'){toast('A save prompt is already open');return;}}}
  // on its own web page (not inside a Claude artifact) the browser saves the file itself
  if(!window.claude){try{const mime=/\.json$/i.test(filename)?'application/json':/\.dxf$/i.test(filename)?'application/dxf':/\.csv$/i.test(filename)?'text/csv':'text/plain',url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:mime})),a=document.createElement('a');
      a.href=url;a.download=filename;a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(url);},4000);toast('Saved '+filename);return;}catch(e){}}
  try{await navigator.clipboard.writeText(typeof data==='string'?data:'');toast('Saving isn’t available here, so it was copied to your clipboard');}
  catch(e){toast('Saving isn’t available in this view');}
}

