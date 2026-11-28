const {test}=require('node:test'),assert=require('node:assert/strict'),{rank}=require('../elo');
test('winner rises and loser falls',()=>assert.deepEqual(rank([{a:'A',b:'B',result:1}]).map(x=>x.rating),[1512,1488]));
test('tie leaves equal ratings',()=>assert.deepEqual(rank([{a:'A',b:'B',result:.5}]).map(x=>x.rating),[1500,1500]));
test('invalid match ignored',()=>assert.deepEqual(rank([{a:'A',b:'A',result:1}]),[]));
test('history has no invented ballots',()=>{const h=require('../historical');assert.equal(h[0].entries.filter(x=>x[2]===1).length,0);assert.equal(h[4].entries.filter(x=>x[2]===null).length,2);});
