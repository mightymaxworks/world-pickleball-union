import test from 'node:test';
import assert from 'node:assert/strict';
import { guideIssueKey, nextGuideIssue } from '../src/lib/rehearsal/guide.ts';

const a={id:'a.0'}, b={id:'b.0'};
const conflict=(kind,player=1)=>({a,b,kind,player,rest:false});
const slots=[{id:'c.0',game:'c',reason:'No court time'}];

test('rehearsal guide reviews clashes, missing or kept slots, then possible clashes',()=>{
  const hard=[conflict('confirmed')], possible=[conflict('possible')], skipped=new Set();
  assert.deepEqual(nextGuideIssue(hard,slots,possible,skipped),{conflict:hard[0]});
  skipped.add(guideIssueKey({conflict:hard[0]}));
  assert.deepEqual(nextGuideIssue(hard,slots,possible,skipped),{unplaced:slots[0]});
  skipped.add(guideIssueKey({unplaced:slots[0]}));
  assert.deepEqual(nextGuideIssue(hard,slots,possible,skipped),{conflict:possible[0]});
  skipped.add(guideIssueKey({conflict:possible[0]}));
  assert.equal(nextGuideIssue(hard,slots,possible,skipped),undefined);
  assert.deepEqual([hard.length,slots.length,possible.length],[1,1,1]);
});

test('review tracks players separately on the same pair and handles reordered slots',()=>{
  const first=conflict('confirmed'), second=conflict('confirmed',2);
  const skipped=new Set([guideIssueKey({conflict:first})]);
  assert.equal(guideIssueKey({conflict:{...first,a:b,b:a}}),guideIssueKey({conflict:first}));
  assert.deepEqual(nextGuideIssue([first,second],[],[],skipped),{conflict:second});
  assert.deepEqual(nextGuideIssue([first],[],[],new Set()),{conflict:first});
  assert.equal(nextGuideIssue([],[],[],skipped),undefined);
});
