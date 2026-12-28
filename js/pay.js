const el = id => document.getElementById(id);
const message = text => el('message').textContent = text;
const money = p => (p / 100).toLocaleString('en-IN', {style:'currency',currency:'INR'});
const id = location.hash.slice(1);
const admin = !!el('login');
function summary(base, fee, gateway) {
  el('summary').hidden = !base;
  el('caption').textContent = gateway ? 'Razorpay total' : 'UPI total';
  el('total').textContent = money(base + (gateway ? fee : 0));
  el('breakdown').textContent = gateway
    ? money(base) + ' + ' + money(fee) + ' gateway fee (2%)'
    : 'No gateway fee';
}
function creator(auth, sdk, create) {
  const form = document.querySelector('form');
  el('login').disabled = false;
  const authError = e => {
    const code = e.code || 'unknown';
    const hints = {'auth/unauthorized-domain':'Add app.corebiq.com to Firebase Authentication authorized domains.', 'auth/operation-not-allowed':'Enable Google provider in Firebase Authentication.', 'auth/popup-closed-by-user':'Sign-in window closed. Try again.', 'auth/network-request-failed':'Check your internet connection.'};
    message('Sign-in failed ('+code+'). '+(hints[code] || 'Try again or contact the administrator.'));
  };
  el('login').onclick = async () => {
    el('login').disabled = true;
    try { await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider()); }
    catch(e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
        try { await sdk.signInWithRedirect(auth,new sdk.GoogleAuthProvider()); } catch(err) { authError(err); }
      } else authError(e);
    } finally { el('login').disabled = false; }
  };
  sdk.getRedirectResult(auth).catch(authError);
  sdk.onAuthStateChanged(auth, user => {
    el('login').hidden = !!user;
    form.hidden = !user;
    el('result').hidden = true;
    message(user ? 'Create a QR payment request. Verify receipts manually.' : 'For CM Filings administrators');
  });
  const base = () => Math.round(el('amount').valueAsNumber * 100);
  form.oninput = () => {
    el('create').textContent = el('gateway').checked ? 'Create test checkout link' : 'Create UPI link';
    el('result').hidden = true;
    summary(base(), Math.round(base()/50), el('gateway').checked);
  };
  form.onsubmit = async event => {
    event.preventDefault();
    form.inert = true;
    el('result').hidden = true;
    message('Creating request…');
    try {
      const service = el('service').value.trim();
      if (!service) return message('Enter an invoice reference.');
      const gateway = false;
      const token = gateway
        ? (await create({base:base(),service,gateway})).data.id
        : 'upi?' + new URLSearchParams({amount:base(),ref:service});
      const url = location.origin + '/client/pay/#' + token;
      el('url').value = el('preview').href = url;
      el('share').href = 'https://wa.me/?text=' + encodeURIComponent('CM Filings payment request · '+money(base())+' '+url);
      el('result').hidden = false;
      message(gateway ? 'Test link created. Razorpay collects no funds.' :
        'UPI link ready. Amount and reference are in the link. Confirm payment in your bank account.');
    } catch (e) {
      message(e.code === 'functions/permission-denied' ? 'Approved CMF admin access required.' :
        'Test checkout unavailable (' + (e.code || 'connection error') + '). Uncheck Razorpay to create a UPI link.');
    } finally { form.inert = false; }
  };
  el('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(el('url').value); message('Link copied.'); }
    catch { el('url').select(); message('Copy the selected link.'); }
  };
}
function checkout({base,fee,service,link,status,test,direct=false}) {
  if (test && status === 'Paid') return message('Test checkout completed. No money was collected.');
  if (status !== 'Pending') return message('Request status · '+status);
  el('description').textContent = direct
    ? 'Check the amount and reference against your invoice. This link is unverified and can be edited.'
    : service;
  if (direct) {
    el('description').prepend(document.createTextNode('Reference · ' + service + ' — '));
    el('upi').hidden = true;
  }
  el('methods').hidden = false;
  const upi = 'upi://pay?pa=6235470148-1@okbizaxis&pn=CMFilings&mc=8931&aid=uGICAgOCz0anvMg&tr=BCR2DN5TRP5YXQIJ&ver=01&mode=01';
  el('razor').hidden = !link || !/^https:\/\/(rzp\.io|rzp\.to|razorpay\.com)\//.test(link);
  if (test) el('razor').textContent += ' · Test only';
  function select(gateway) {
    summary(base,fee,gateway);
    el('upi').classList.toggle('outline',gateway);
    el('razor').classList.toggle('outline',!gateway);
    el('direct').hidden = gateway;
    el('pay').href = gateway ? link : upi;
    el('pay').textContent = gateway ? (test ? 'Open test checkout' : 'Pay with Razorpay') : 'Open UPI app';
    message(direct ? 'Already paid? Do not pay again. This link does not track payments.' : gateway && test ? 'Simulation only. This will not collect money.' : 'Reference · '+id);
  }
  el('upi').onclick = () => select(false);
  el('razor').onclick = () => select(true);
  select(false);
  el('upi').hidden = true;
  el('razor').hidden = true;
  el('pay').hidden = true;
  const canvas = document.querySelector('canvas');
  // Original merchant QR module matrix, extracted from the supplied printed QR.
  const rows='1fc39e79a7f,1059f95b841,174caee055d,17587178c5d,1743a42315d,105c39cb841,1fd5555557f,464c2100,1f71e9fcdaa,c9a17a1275,85d25df12a,19a953911a3,449245c02f,b9479af173,6d34213480,1e1e13e66ba,1a4f8aced26,170ecfa52d5,3ecf8de1b4,35afe26c1,5e4731f186,b15a47b251,3f47dca4a8,a9960d2238,bf5fcdcda4,1dbc433327e,cfc35c7c7c,1cbb40f6611,6d260f105,102479f71bd,176f4253174,17aa5396629,17cb5e4ddfd,1c8ba431e,1fd8f88b75c,1045ad93519,17525229dfc,175d2c7f98b,1754f583674,105d64c349a,1fd17c7eed0'.split(',');
  canvas.width=canvas.height=490;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,490,490);
  ctx.fillStyle='#000';
  rows.forEach((r,y)=>Array.from(BigInt('0x'+r).toString(2).padStart(41,'0')).forEach((b,x)=>{if(b==='1')ctx.fillRect((x+4)*10,(y+4)*10,10,10);}));
  canvas.style.maxWidth='100%'; canvas.style.height='auto'; canvas.hidden=false;
  const save=el('saveqr');
  if(save){save.disabled=false;save.onclick=()=>{const a=document.createElement('a');a.download='CM-FILINGS-UPI.png';a.href=canvas.toDataURL('image/png');a.click();};}

}
async function start() {
  if (!admin && id.startsWith('upi?')) {
    const params = new URLSearchParams(id.slice(4));
    const raw = params.get('amount');
    const service = params.get('ref')?.trim();
    if (!/^[1-9][0-9]{2,8}$/.test(raw) || Number(raw) > 980392156 ||
        !service || service.length > 100 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(service) ||
        params.size !== 2) return message('Invalid UPI link. Ask for a new payment link.');
    return checkout({base:Number(raw),service,status:'Pending',direct:true});
  }
  if (!admin && !/^CP-[a-f0-9]{32}$/.test(id)) return message('Open the full payment link sent by CM Filings.');
  const load = name => import('https://www.gstatic.com/firebasejs/11.10.0/firebase-'+name+'.js');
  const [{initializeApp},sdk,{getFunctions,httpsCallable}] = await Promise.all(['app','auth','functions'].map(load));
  const app = initializeApp(window.CMF_FIREBASE_CONFIG);
  const call = name => httpsCallable(getFunctions(app,'asia-south1'),name);
  if (admin) creator(sdk.getAuth(app),sdk,call('createPayRequest'));
  else checkout((await call('readPayRequest')({id})).data);
}
window.onhashchange = () => location.reload();
start().catch(() => message('Payment service unavailable. Check your link or try again later.'));
