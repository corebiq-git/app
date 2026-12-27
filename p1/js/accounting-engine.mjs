// Integer-paise accounting arithmetic. Positive balances are debit.
export function moneyPaise(value) {
  if (value === '' || value == null || typeof value === 'boolean') throw Error('Enter an amount.');
  const n=Number(value), p=Math.round(n*100);
  if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(p)||Math.abs(n*100-p)>0.000001)throw Error('Enter a valid amount with up to two decimal places.');
  return p;
}
export function makeReport(accounts,vouchers,from,to) {
  const map=new Map(accounts.map(a=>[a.id,{...a,opening:a.opening||0,debit:0,credit:0}]));
  const issues=[];
  for(const v of vouchers){
    if(!v.date||v.date>to)continue;
    if(!Number.isSafeInteger(v.amountPaise)||v.amountPaise<=0||v.debitId===v.creditId){issues.push(v.id+': invalid voucher');continue;}
    for(const [id,sign] of [[v.debitId,1],[v.creditId,-1]]){
      if(!map.has(id)){map.set(id,{id,name:'Missing account '+id,group:'Unclassified',opening:0,debit:0,credit:0});issues.push(v.id+': missing account '+id);}
      const a=map.get(id);
      if(v.date<from)a.opening+=sign*v.amountPaise;
      else if(sign===1)a.debit+=v.amountPaise;else a.credit+=v.amountPaise;
    }
  }
  const rows=[...map.values()].map(a=>({...a,closing:a.opening+a.debit-a.credit}));
  if(rows.some(a=>![a.opening,a.debit,a.credit,a.closing].every(Number.isSafeInteger)))throw Error('Report exceeds safe integer range.');
  const totals=rows.reduce((t,a)=>({opening:t.opening+a.opening,debit:t.debit+a.debit,credit:t.credit+a.credit,closing:t.closing+a.closing}),{opening:0,debit:0,credit:0,closing:0});
  if(!Object.values(totals).every(Number.isSafeInteger))throw Error('Report total exceeds safe integer range.');
  return {rows,totals,issues};
}
