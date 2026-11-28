function palate(scores){
 const people=new Map();
 for(const s of scores){
 if(!people.has(s.user_id))people.set(s.user_id,{id:s.user_id,name:s.participant,items:new Map()});
 const p=people.get(s.user_id),key=String(s.whiskey).trim().toLowerCase();
 const values=p.items.get(key)||[];values.push(s.rating);p.items.set(key,values);
 }
 const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
 const ps=[...people.values()];
 return ps.map(a=>({id:a.id,name:a.name,cells:ps.map(b=>{
 const common=[...a.items.keys()].filter(k=>b.items.has(k));
 return {id:b.id,name:b.name,overlap:common.length,agreement:common.length<3?null:Math.round(100*(1-avg(common.map(k=>Math.abs(avg(a.items.get(k))-avg(b.items.get(k)))))/9))};
 })}));
}
module.exports={palate};
