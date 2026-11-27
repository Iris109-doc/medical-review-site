import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateCourses,validateState,mergeCourses,mergeStates,emptyState} from '../model.js';
const read=async n=>JSON.parse(await readFile(new URL('../data/'+n,import.meta.url),'utf8'));
const {courses}=await read('courses.json');
const bundle=await read('eczema-dermatitis-v1.json');
assert.deepEqual(Object.keys(bundle).sort(),['courses','kind','schemaVersion']);
assert.equal(bundle.kind,'medical-review-content');assert.equal(bundle.courses.length,1);
validateCourses(bundle.courses);
const c=bundle.courses[0], mc=c.questions.filter(q=>q.type==='mcq');
assert.equal(c.id,'derm-eczema-dermatitis');assert.equal(c.revision,1);
assert.deepEqual(courses.find(x=>x.id===c.id),c);
assert.equal(c.nodes.length,20);assert.equal(c.card.rows.length,10);
assert.equal(mc.length,100);assert.equal(c.questions.filter(q=>q.type==='short').length,12);
assert.equal(new Set(mc.map(q=>q.objective)).size,100);
for(let i=0;i<4;i++)assert.equal(mc.filter(q=>q.answer===i).length,25);
assert.ok(c.nodes.every(n=>n.weak===false));
assert.ok(c.card.rows.every(r=>!r.label.includes('★')));
const forbidden=new Set(['attempts','state','userAnswer','userAnswerVerbatim','results','mastery','archivedOn','selected','score','exportedAt']);
function audit(v){if(Array.isArray(v))v.forEach(audit);else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){assert.ok(!forbidden.has(k),`Private field: ${k}`);audit(x)}}
audit(bundle);
for(const row of c.card.rows){assert.ok(c.nodes.some(n=>n.id===row.nodeId));for(const r of row.sources){const s=c.sources.find(s=>s.id===r.sourceId);assert.ok(s&&r.pages.length&&r.pages.every(p=>p>=1&&p<=s.pages))}}
const canonical=s=>s.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
const prompts=courses.flatMap(c=>c.questions.map(q=>canonical(q.prompt)));
assert.equal(new Set(prompts).size,prompts.length,'Cross-course normalized duplicate');
const old=courses.filter(x=>x.id!==c.id), added=mergeCourses(old,bundle.courses);
assert.equal(added.added,1);assert.deepEqual(added.courses,[...old,c]);
assert.equal(mergeCourses(courses,bundle.courses).skipped,1);
const before=emptyState();
for(const other of old){const q=other.questions.find(q=>q.type==='mcq');before.attempts.push({id:`synthetic-${other.id}`,courseId:other.id,revision:other.revision,questionId:q.id,selected:q.answer,correct:true,at:1});before.read[`${other.id}/${other.nodes[0].id}`]=true;before.mastery[`${other.id}/${other.nodes[0].id}`]='learning'}
validateState(before,courses);assert.deepEqual(mergeStates(before,emptyState(),added.courses),before);
const both=structuredClone(before);both.attempts.push({id:'synthetic-eczema',courseId:c.id,revision:1,questionId:mc[0].id,selected:mc[0].answer,correct:true,at:2});
const v2=structuredClone(bundle.courses);v2[0].revision=2;const upgraded=mergeCourses(courses,v2).courses;
assert.deepEqual(mergeStates(both,emptyState(),upgraded),before);
assert.equal(mergeCourses(upgraded,bundle.courses).skipped,1);
const conflict=structuredClone(bundle.courses);conflict[0].questions[0].prompt+='修改';assert.throws(()=>mergeCourses(courses,conflict),/同版本内容冲突/);
const reading=c.nodes.find(n=>n.id==='pt-reading');assert.ok(reading.correction.includes('无浸润'));
assert.ok(c.card.rows.find(r=>r.nodeId==='pt-reading').text.includes('不能仅凭无浸润'));
console.log('PASS: eczema v1, 20 nodes, one 10-row card, 100 distinct MCQ objectives, 12 short, A/B/C/D each 25, public fields, source bounds, cross-course deduplication and version/history isolation.');
