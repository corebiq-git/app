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
  el('login').onclick = () => sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider())
    .catch(() => message('Sign-in failed. Allow pop-ups and try again.'));
  sdk.onAuthStateChanged(auth, user => {
    el('login').hidden = !!user;
    form.hidden = !user;
    el('result').hidden = true;
    message(user ? 'UPI goes to corebiq@ybl. Test checkout collects no funds.' : 'For CM Filings administrators');
  });
  const base = () => Math.round(el('amount').valueAsNumber * 100);
  form.oninput = () => {
    el('result').hidden = true;
    summary(base(), Math.round(base()/50), el('gateway').checked);
  };
  form.onsubmit = async event => {
    event.preventDefault();
    form.inert = true;
    el('result').hidden = true;
    message('Creating request…');
    try {
      const {data} = await create({base:base(),service:el('service').value.trim(),gateway:el('gateway').checked});
      const url = location.origin + '/client/pay/#' + data.id;
      el('url').value = el('preview').href = url;
      el('share').href = 'https://wa.me/?text=' + encodeURIComponent('CM Filings payment request · '+money(base())+' '+url);
      el('result').hidden = false;
      message('Anyone with this link can view the request.');
    } catch (e) {
      message(e.code === 'functions/permission-denied' ? 'Approved CMF admin access required.' :
        'Could not create the request. Check Firebase deployment and Razorpay settings.');
    } finally { form.inert = false; }
  };
  el('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(el('url').value); message('Link copied.'); }
    catch { el('url').select(); message('Copy the selected link.'); }
  };
}
function checkout({base,fee,service,link,status,test}) {
  if (test && status === 'Paid') return message('Test checkout completed. No money was collected.');
  if (status !== 'Pending') return message('Request status · '+status);
  el('description').textContent = service;
  el('methods').hidden = false;
  const upi = 'upi://pay?pa=corebiq%40ybl&pn=CMFILINGS&cu=INR&am='+(base/100).toFixed(2)+'&tn='+id;
  el('razor').hidden = !link || !/^https:\/\/(rzp\.io|rzp\.to|razorpay\.com)\//.test(link);
  if (test) el('razor').textContent += ' · Test only';
  function select(gateway) {
    summary(base,fee,gateway);
    el('upi').classList.toggle('outline',gateway);
    el('razor').classList.toggle('outline',!gateway);
    el('direct').hidden = gateway;
    el('pay').href = gateway ? link : upi;
    el('pay').textContent = gateway ? (test ? 'Open test checkout' : 'Pay with Razorpay') : 'Open UPI app';
    message(gateway && test ? 'Simulation only. This will not collect money.' : 'Reference · '+id);
  }
  el('upi').onclick = () => select(false);
  el('razor').onclick = () => select(true);
  select(false);
  const canvas = document.querySelector('canvas');
  import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm')
    .then(q => q.default.toCanvas(canvas,upi,{width:448}))
    .then(() => canvas.hidden = false).catch(() => canvas.hidden = true);
}
async function start() {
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
