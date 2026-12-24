// Makes thousands of correct invoices, then changes one digit in each. Any mark on a correct one is a false alarm,
// any changed one without a mark is a miss. Usage: node scripts/invoices.mjs [how many]
import { check } from '../src/index.js';
let s=11; const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;}, I=(a,b)=>a+Math.floor(R()*(b-a+1)), P=(a)=>a[I(0,a.length-1)];
const fmt={ en:(v,d)=>v.toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g,','), eu:(v,d)=>v.toFixed(d).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.'), sp:(v,d)=>v.toFixed(d).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0'), plain:(v,d)=>v.toFixed(d) };
const names=['Design','Build','Hosting','Support','Copy','Photos','Training','Licences','Travel','Printing','SEO','Ads'];
const r2=(x)=>Math.round((x+1e-9)*100)/100;
function make(){ const st=P(Object.keys(fmt)), f=fmt[st], d=P([0,2,2]), n=I(2,9), rnd=d?r2:Math.round, rows=[], qty=R()<.6, disc=R()<.3, vat=P([0,0,5,19,20]), cells=[];
 let sum=0; for(let i=0;i<n;i++){ const q=I(1,40), p=d?r2(I(500,90000)/100):I(5,900), a=qty?rnd(q*p):d?r2(I(5000,900000)/100):I(50,9000); sum=rnd(sum+a); rows.push(qty?[names[i],String(q),f(p,d),f(a,d)]:[names[i],f(a,d)]); }
 const pad=qty?['','']:[], add=(l,v)=>rows.push([l,...pad,f(v,d)]); let t=sum;
 if(disc||vat)add('Subtotal',sum); if(disc){const x=rnd(sum*.1);t=rnd(t-x);add('Discount 10%',R()<.5?x:-x);} if(vat){const x=rnd(t*vat/100);add(`VAT ${vat}%`,x);t=rnd(t+x);} add('Total',t);
 return {head:qty?['Item','Qty','Unit price','Amount']:['Item','Amount'],rows,st}; }
const md=(m)=>`| ${m.head.join(' | ')} |\n|${'---|'.repeat(m.head.length)}\n${m.rows.map(r=>`| ${r.join(' | ')} |`).join('\n')}`;
let fa=0,n=0,miss=0,tried=0,chk=0; const ex=[], mx=[];
for(let k=0;k<(+process.argv[2]||6000);k++){ const m=make(); n++; const f=check(md(m)).findings.filter(x=>x.level!=='note'); if(f.length){fa++; if(ex.length<12)ex.push(md(m)+'\n   >> '+f.map(x=>x.level+' '+x.title).join(' ; '));continue;}
 const r=I(0,m.rows.length-1), c=m.rows[r].length-1, o=m.rows[r][c], at=[...o.matchAll(/\d/g)].map(x=>x.index), i=P(at), g=String((+o[i]+I(1,9))%10); if(i===at[0]&&g==='0')continue; m.rows[r][c]=o.slice(0,i)+g+o.slice(i+1); tried++;
 const q=check(md(m)).findings.filter(x=>x.level!=='note'); if(!q.length){miss++; if(mx.length<14)mx.push(`${o} -> ${m.rows[r][c]} (${m.rows[r][0]}) `+m.rows.map(x=>x[x.length-1]).join(' '));} else if(q.every(x=>x.level==='check'))chk++; }
console.log({n,falseAlarms:fa,tried,missed:miss,caught:(100*(1-miss/tried)).toFixed(1)+'%',onlyCheck:chk}); if(process.env.SHOW)console.log(ex.join('\n'),mx.join('\n'));
