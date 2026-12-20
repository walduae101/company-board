import test from 'node:test';
import assert from 'node:assert/strict';
import {seatLabels} from '../public/room.js';

const members = Array.from({length:30},(_,i)=>({id:i?'p'+i:'gm',name:i?'عضو الفريق '+(i+1):'ريم'}));
const measure = name => 8 * [...name].length;
const points = members.map((m,i)=>({id:m.id,visible:true,x:32+44*(i%5),y:24+30*Math.floor(i/5)}));

test('a tight room gives every desk a distinct, legible seat linked to roster order',()=>{
  const labels=seatLabels(members,points,240,228,measure,20);
  assert.equal(labels.length,30);
  assert.deepEqual(labels.map(l=>l.text),members.map((_,i)=>String(i+1)));
  for (const label of labels) {
    assert.equal(label.numbered,true);
    assert(label.width>=measure(label.text));
    assert(label.left-label.width/2>=0 && label.left+label.width/2<=240);
    assert(label.top>=0 && label.top+20<=228);
  }
});

test('filtering an animation does not renumber seats or leave a former member on screen',()=>{
  const remaining=members.slice(0,6);
  const visible=points.map((p,i)=>({...p,visible:i!==1}));
  const labels=seatLabels(remaining,visible,240,228,measure,20);
  assert.deepEqual(labels.map(l=>l.id),['gm','p2','p3','p4','p5']);
  // The lead can now fit her name. The vacant second seat stays unassigned.
  assert.deepEqual(labels.map(l=>l.text),['ريم','3','4','5','6']);
});

test('numeric nicknames cannot masquerade as a neighboring seat',()=>{
  const sample=[{id:'gm',name:'2'},{id:'p1',name:'A lengthy surname'}];
  const labels=seatLabels(sample,[points[0],{...points[1],x:113}],180,200,measure,20);
  assert.deepEqual(labels.map(l=>l.text),['1','A']);
  assert.equal(labels[0].numbered,true);
});

test('full names return with space, using the first name only when unique',()=>{
  const two=[{id:'gm',name:'ريم'},{id:'p1',name:'مبارك المنصوري'}];
  const wide=[{...points[0],x:100},{...points[1],x:350}];
  assert.deepEqual(seatLabels(two,wide,480,200,measure,20).map(l=>l.text),['ريم','مبارك المنصوري']);
  const near=[{...points[0],x:40},{...points[1],x:116}];
  assert.deepEqual(seatLabels(two,near,165,200,measure,20).map(l=>l.text),['ريم','مبارك']);
  const namesakes=[{id:'gm',name:'ريم'},{id:'p1',name:'ريم'}];
  assert.deepEqual(seatLabels(namesakes,wide,480,200,measure,20).map(l=>l.text),['1','2']);
});
