import {test} from 'node:test';
import assert from 'node:assert/strict';
import {metazoneTemplate,parseCommunityPolicy,foundationReleaseIssues} from '../src/lib/community-rewards/policy.ts';
import {previewCommunityCompetition} from '../src/lib/community-rewards/preview.ts';

const input=()=>({mode:'fictional-preview',level:'weekly',policy:metazoneTemplate(),
  players:[{id:'p1',attended:true,placement:1},{id:'p2',attended:true,placement:2},
    {id:'p3',attended:true},{id:'p4',attended:true},{id:'absent',attended:false},{id:'spectator',attended:true}],
  matches:[
    {id:'m1',left:['p1','p2'],right:['p3','p4'],result:'left'},
    {id:'m2',left:['p1','p3'],right:['p2','p4'],result:'left'},
    {id:'m3',left:['p1'],right:['absent'],result:'walkover'}
  ]});
test('source template values and separate wallet incentives',()=>{
  const p=metazoneTemplate();
  assert.deepEqual(parseCommunityPolicy(p),p);
  assert.equal(p.welcomeWallet,200);
  assert.deepEqual(p.levels.weekly,{feeMinor:1500,participation:10,win:5,placements:[30,20,15],maxScoredWins:null});
  assert.deepEqual(p.levels.monthly.placements,[50,25,10]);
  assert.deepEqual(p.levels.championship.placements,[150,80,30]);
  assert.deepEqual(Object.values(p.rewards),[50,100,150,200,300]);
  p.levels.weekly.win=999;
  assert.equal(metazoneTemplate().levels.weekly.win,5);
});
test('rules reject malformed inputs and negative/fractional/inverted points',()=>{
  for(const edit of [p=>p.levels.weekly.win=-1,p=>p.levels.monthly.participation=0.1,
    p=>p.levels.championship.placements=[1,2,3],p=>p.version=0,p=>p.currency='yuan',
    p=>p.referral.verifiedVisits=1,p=>p.rewards.courtVoucher=0,p=>p.levels.weekly.maxScoredWins=999]) {
    const p=metazoneTemplate();edit(p);assert.equal(parseCommunityPolicy(p),null);
  }
  assert.equal(parseCommunityPolicy(null),null);
  assert.equal(parseCommunityPolicy({}),null);
});
test('deterministic competition preview counts individual wins and participation only once',()=>{
  const result=previewCommunityCompetition(input());
  assert.equal(result.status,'preview');
  assert.equal(result.releaseEligible,false);
  assert.equal(result.rows.find(r=>r.playerId==='p1').seasonPoints,50);
  assert.equal(result.rows.find(r=>r.playerId==='p2').walletPoints,35);
  assert.equal(result.rows.find(r=>r.playerId==='p3').seasonPoints,15);
  assert.equal(result.rows.find(r=>r.playerId==='p4').seasonPoints,10);
  assert.equal(result.rows.find(r=>r.playerId==='absent').seasonPoints,0);
  assert.equal(result.rows.find(r=>r.playerId==='spectator').walletPoints,0);
  assert.deepEqual(previewCommunityCompetition(input()),result);
});
test('cap affects win points, not actual wins; no deductions for losses',()=>{
  const data=input();data.policy.levels.weekly.maxScoredWins=1;
  const row=previewCommunityCompetition(data).rows[0];
  assert.equal(row.wins,2);assert.equal(row.scoredWins,1);
  assert.equal(row.seasonPoints,45);assert.equal(row.walletPoints,45);
});
test('other levels use their own immutable policy edition',()=>{
  const d=input();d.level='championship';d.policy.version=4;
  const preview=previewCommunityCompetition(d);
  assert.equal(preview.policyVersion,4);
  assert.equal(preview.rows[0].seasonPoints,280);
  assert.equal(metazoneTemplate().version,1);
});
test('duplicate players, duplicate matches, repeated identities and unknown participants fail',()=>{
  for(const edit of [d=>d.players.push(d.players[0]),d=>d.matches.push(d.matches[0]),
    d=>d.matches[0].right=['p1','p4'],d=>d.matches[0].right=['unknown','p4'],
    d=>d.matches[0].left=['p1'],d=>d.matches[0].result='unexpected']) {
    const d=input();edit(d);assert.equal(previewCommunityCompetition(d).status,'invalid');
  }
});
test('walkovers and cancelled matches never award wins or placement without actual play',()=>{
  const d=input();d.matches=d.matches.map(m=>({...m,result:'cancelled'}));
  assert.equal(previewCommunityCompetition(d).status,'invalid');
  d.players.forEach(p=>delete p.placement);
  assert.ok(previewCommunityCompetition(d).rows.every(p=>p.seasonPoints===0));
});
test('unconfirmed attendance cannot generate played match awards',()=>{
  const d=input();d.players[0].attended=false;
  assert.equal(previewCommunityCompetition(d).status,'invalid');
});
test('live mode cannot issue awards and rule caps alone cannot activate the programme',()=>{
  const d=input();d.mode='live';
  assert.equal(previewCommunityCompetition(d).status,'invalid');
  assert.equal(foundationReleaseIssues(metazoneTemplate()).length,6);
  const p=metazoneTemplate();Object.values(p.levels).forEach(r=>r.maxScoredWins=5);
  assert.equal(foundationReleaseIssues(p).length,3);
});
