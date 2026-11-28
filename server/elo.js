function rank(matches,k=24){
 const map=new Map();
 const get=n=>{if(!map.has(n))map.set(n,{whiskey:n,rating:1500,matches:0});return map.get(n)};
 for(const m of matches){
 if(!m.a||!m.b||m.a===m.b||![0,.5,1].includes(m.result))continue;
 const a=get(m.a),b=get(m.b),expected=1/(1+10**((b.rating-a.rating)/400)),delta=k*(m.result-expected);
 a.rating+=delta;b.rating-=delta;a.matches++;b.matches++;
 }
 return [...map.values()].map(x=>({...x,rating:Math.round(x.rating),provisional:x.matches<5})).sort((a,b)=>b.rating-a.rating||a.whiskey.localeCompare(b.whiskey));
}
module.exports={rank};
