/* Pure rules shared by the standalone HTML and its checks. */
const Game = (() => {
  const prizeKeys = [...Array.from({length:4},(_,i)=>`Q${i+1}`),...Array.from({length:4},(_,i)=>`K${i+1}`),...Array.from({length:5},(_,i)=>`R${i+1}`),...Array.from({length:5},(_,i)=>`C${i+1}`),'FH','FH2'];
  const label = key => key==='FH'?'Full house':key==='FH2'?'Second Full house':key[0]==='Q'?`Quick 5 · Bus ${key.slice(1)}`:key[0]==='K'?`4 Corners · Bus ${key.slice(1)}`:`${key[0]==='R'?'Row':'Column'} ${key.slice(1)}`;
  function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
  function shuffle(xs,random){for(let i=xs.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]];}return xs;}
  function validateBank(rows){
    if(!Array.isArray(rows)||rows.length<24)throw Error('At least 24 question/answer rows are required.');
    const ids=new Set(),questions=new Set();
    return rows.map((r,i)=>{
      const id=String(r.Number??'').trim(),q=String(r.Question??'').trim(),a=String(r.Answer??'').trim();
      if(!id||!q||!a)throw Error(`Row ${i+2}: Number, Question and Answer are required.`);
      if(ids.has(id))throw Error(`Duplicate Number: ${id}`);
      if(questions.has(q.normalize('NFC')))throw Error(`Duplicate question at row ${i+2}.`);
      ids.add(id);questions.add(q.normalize('NFC'));
      return {Number:id,Question:q,Answer:a};
    });
  }
  function tickets(bank,seed){
    const random=rng(seed),seen=new Set();return Array.from({length:160},(_,n)=>{
      let cells,key;do{const columns=[];for(let col=0;col<5;col++){const range=bank.filter(q=>Number(q.Number)>=col*20+1&&Number(q.Number)<=(col+1)*20);if(range.length<5)throw Error(`Ticket column ${col+1} needs at least five questions in range ${col*20+1}-${(col+1)*20}.`);columns.push(shuffle(range.map(q=>q.Number),random).slice(0,5));}cells=Array.from({length:5},(_,row)=>columns.map(column=>column[row])).flat();cells[Math.floor(random()*25)]=null;key=JSON.stringify(cells);}while(seen.has(key));
      seen.add(key);return {number:n+1,bus:Math.floor(n/40)+1,cells};
    });
  }
  function create(bank,seed){bank=validateBank(bank);return {schema:1,id:`${seed.toString(36)}-${Date.now().toString(36)}`,seed,bank,tickets:tickets(bank,seed),draws:[],rounds:[],claims:[],awards:[],audit:[],revision:0};}
  function resetPlay(s){s.runId=`${s.id}-run-${s.revision+1}-${Date.now().toString(36)}`;s.draws=[];s.rounds=[];s.claims=[];s.awards=[];return s;}
  function current(s){return s.rounds.at(-1)||null;}
  function positions(key){if(key==='FH'||key[0]==='Q')return Array.from({length:25},(_,i)=>i);if(key[0]==='K')return [0,4,20,24];if(!prizeKeys.includes(key))throw Error('Choose a valid prize.');const n=Number(key[1])-1;return Array.from({length:5},(_,i)=>key[0]==='R'?n*5+i:i*5+n);}
  function scores(s){return [1,2,3,4].map(bus=>s.rounds.reduce((t,r)=>t+(r.results[bus-1]==='correct'?2:0),0)+s.awards.filter(a=>a.bus===bus).reduce((t,a)=>t+a.points,0));}
  function check(s,number,key){
    const ticket=s.tickets.find(t=>t.number===Number(number));
    if(!ticket)return {ok:false,reason:'Ticket number must be from 1 to 160.',missing:[]};
    if(!prizeKeys.includes(key))return {ok:false,reason:'Choose a valid prize.',missing:[]};
    if(key==='FH2'&&!s.awards.some(a=>a.prize==='FH'))return {ok:false,reason:'Second Full house opens only after the first Full house has been confirmed.',missing:[]};
    const idx=new Map(s.draws.map((id,i)=>[id,i+1]));
    if((key[0]==='Q'||key[0]==='K')&&Number(key.slice(1))!==ticket.bus)return {ok:false,reason:`This prize is reserved for Bus ${ticket.bus}.`,missing:[]};
    const allMarked=Array.from({length:25},(_,i)=>ticket.cells[i]).filter(x=>x!==null);
    const needed=positions(key).map(i=>ticket.cells[i]).filter(x=>x!==null);
    if(key[0]==='Q')needed.splice(0,needed.length,...allMarked.slice(0,5));
    const released=s.rounds.filter(r=>r.released).length;
    let missing=needed.filter(id=>!idx.has(id)||idx.get(id)>released);
    let completion=missing.length?null:Math.max(0,...needed.map(id=>idx.get(id)));
    if(key[0]==='Q'){
      const announced=allMarked.filter(id=>idx.has(id)&&idx.get(id)<=released).sort((a,b)=>idx.get(a)-idx.get(b));
      missing=announced.length>=5?[]:allMarked.filter(id=>!announced.includes(id));
      completion=announced.length>=5?idx.get(announced[4]):null;
    }
    const prior=s.awards.find(a=>a.ticket===ticket.number);
    const won=s.awards.find(a=>a.prize===key);
    let reason='Valid claim. Host may confirm.';
    if(prior)reason=`Ticket already won ${label(prior.prize)} and is ineligible for another prize.`;
    else if(missing.length)reason=`${missing.length} answer(s) have not been announced.`;
    else if(won&&won.completion!==completion)reason=`Prize was won on question ${won.completion}. This ticket completed on question ${completion}.`;
    return {ok:!prior&&!missing.length&&(!won||won.completion===completion),reason,missing,completion,ticket,points:key==='FH'?25:key==='FH2'?15:(key[0]==='Q'||key[0]==='K'?0:10)};
  }
  function draw(s,random=Math.random){
    const r=current(s);
    if(r&&(!r.released||r.results.some(x=>x===null)))throw Error('Record all four bus results and announce the answer first.');
    if(s.claims.some(c=>c.status==='pending'))throw Error('Review pending claims before drawing again.');
    const available=s.bank.filter(q=>!s.draws.includes(q.Number));if(!available.length)throw Error('All questions have been drawn.');
    const q=available[Math.floor(random()*available.length)];s.draws.push(q.Number);s.rounds.push({id:q.Number,results:[null,null,null,null],released:false});return q;
  }
  function result(s,bus,value,id){
    const r=current(s);if(!r||r.id!==id)throw Error('The question changed. Please try again.');
    if(r.released)throw Error('The answer has already been announced.');
    if(!Number.isInteger(bus)||bus<1||bus>4||!['correct','pass'].includes(value))throw Error('Invalid bus result.');
    if(r.results[bus-1]!==null)throw Error('Result already recorded.');r.results[bus-1]=value;
  }
  function release(s,{skipPending=false}={}){const r=current(s);if(!r)throw Error('Draw a question first.');if(r.results.some(x=>x===null)&&!skipPending)throw Error('Record all four bus results first, or enable rehearsal mode to skip unanswered buses.');if(skipPending)r.results=r.results.map(x=>x===null?'pass':x);r.released=true;}
  function claim(s,number,key,bus){
    const r=current(s);if(!r||!r.released)throw Error('Wait for the host to announce the answer.');
    const t=s.tickets.find(t=>t.number===Number(number));if(!t)throw Error('Ticket number must be from 1 to 160.');
    if(bus&&t.bus!==bus)throw Error(`This ticket belongs to Bus ${t.bus}.`);
    if(!prizeKeys.includes(key))throw Error('Choose a valid prize.');
    const exists=s.claims.find(c=>c.ticket===t.number&&c.prize===key&&c.status==='pending');if(exists)return exists;
    if(s.claims.length>5000)throw Error('Claim limit reached.');
    const c={id:`claim-${s.claims.length+1}`,ticket:t.number,bus:t.bus,prize:key,submittedAt:s.draws.length,status:'pending'};s.claims.push(c);return c;
  }
  function decide(s,id,accept){const c=s.claims.find(c=>c.id===id);if(!c||c.status!=='pending')throw Error('Claim already reviewed.');const v=check(s,c.ticket,c.prize);if(accept&&!v.ok)throw Error(v.reason);c.status=accept?'confirmed':'rejected';c.reason=accept?'Confirmed by host':v.reason==='Valid claim. Host may confirm.'?'Declined by host':v.reason;
    if(accept)s.awards.push({ticket:c.ticket,bus:c.bus,prize:c.prize,completion:v.completion,confirmedAt:s.draws.length,points:v.points});return c;
  }
  function fixedPositions(key){if(key==='FH'||key==='FH2'||key[0]==='Q')return Array.from({length:25},(_,i)=>i);if(key[0]==='K')return [0,4,20,24];if(!prizeKeys.includes(key))throw Error('Choose a valid prize.');const n=Number(key[1])-1;return Array.from({length:5},(_,i)=>key[0]==='R'?n*5+i:i*5+n);}
  return {prizeKeys,label,validateBank,tickets,create,resetPlay,current,positions:fixedPositions,scores,check,draw,result,release,claim,decide};
})();
if(typeof module!=='undefined')module.exports=Game;
