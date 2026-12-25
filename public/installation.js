const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
async function installation(){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('docpocket-installation',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('keys');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  const read=()=>new Promise((resolve,reject)=>{
    const req=db.transaction('keys').objectStore('keys').get('device');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try{
    const stored=await read();
    if(stored)return stored;
    const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('keys','readwrite');
      tx.oncomplete=resolve;
      tx.onabort=()=>tx.error?.name==='ConstraintError'?resolve():reject(tx.error);
      tx.objectStore('keys').add(pair,'device');
    });
    return await read();
  }finally{db.close()}
}

export async function verifyInstallation(){
  const endpoint='/api/demo-session';
  const options={cache:'no-store',redirect:'error'};
  const pair=await installation();
  const response=await fetch(endpoint,options);
  if(!response.ok)return response;
  const challenge=await response.json();
  const key=encode(await crypto.subtle.exportKey('raw',pair.publicKey));
  const proof=encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,
    new TextEncoder().encode(challenge.token)));
  return fetch(endpoint,{...options,method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...challenge,key,proof})});
}

if(document.querySelector('#check-installation')){
  verifyInstallation().then(response=>{
    if(response.ok||response.status===403)location.replace('/');
    else throw Error();
  }).catch(()=>{
    document.querySelector('#check-installation').textContent='Unable to verify this installation. Check your connection and reload.';
  });
}

// The private key stays in this installation. Check storage before spending the invitation.
const activation=document.querySelector('form[data-activate]');
if(activation){
  activation.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=activation.querySelector('button');
    if(button.disabled)return;
    button.disabled=true;
    try{
      const pair=await installation();
      await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,new Uint8Array(32));
      activation.elements.publicKey.value=encode(await crypto.subtle.exportKey('raw',pair.publicKey));
      activation.submit();
    }catch{
      button.disabled=false;
      document.querySelector('#activation-error').textContent='Allow website storage and try again. Your invitation has not been used.';
    }
  });
}
