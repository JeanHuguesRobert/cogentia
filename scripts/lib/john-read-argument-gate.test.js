import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeJohnReadArguments} from './john-read-argument-gate.js';
test('bounded read selector enables hosted browser tab and iframe inspection',()=>{
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',{action:'tabs',include_url:false}),{action:'tabs',include_url:false});
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',{action:'structure',tab_id:42}),{action:'structure',tab_id:42});
 assert.deepEqual(normalizeJohnReadArguments('browser.navigation.instances',{}),{});
});
test('no arbitrary fields, capability escalation or missing actions reach COP',()=>{
 for(const [cap,arg] of [['browser.form.fill',{action:'tabs'}],['browser.hosted.inspect',{}],
  ['browser.hosted.inspect',{action:'frames'}],['browser.hosted.inspect',{action:'tabs',password:'secret'}],
  ['browser.navigation.instances',{action:'tabs'}],['browser.hosted.inspect',{action:'structure',tab_id:0}],
  ['browser.hosted.inspect',{action:'tabs',max_chars:3}]])assert.throws(()=>normalizeJohnReadArguments(cap,arg));
});

test('UID observation is opt-in and URL-pinned, without enlarging the action set',()=>{
 const args={action:'structure',tab_id:42,include_element_identity:true,expected_url:'https://example.org/form'};
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',args),args);
 for(const bad of [{...args,expected_url:undefined},{...args,expected_url:'http://example.org'},
  {...args,action:'context'},{...args,frame_id:'other'},{...args,include_element_identity:false}])
  assert.throws(()=>normalizeJohnReadArguments('browser.hosted.inspect',bad));
});

test('managed frame identity observation requires the existing frame selector and validates explicit instance',()=>{
 const args={action:'frame_structure',browser_instance_id:'firefox-fixture',tab_id:42,
  expected_url:'https://parent.example/form',frame_id:'child',expected_frame_origin:'https://frame.example',
  include_element_identity:true};
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',args),args);
 for(const bad of [{...args,browser_instance_id:''},{...args,frame_id:undefined},
  {...args,expected_frame_origin:'https://frame.example/path'},{...args,action:'status'}])
  assert.throws(()=>normalizeJohnReadArguments('browser.hosted.inspect',bad));
});

test('context read diagnoses a misplaced URL selector without relaxing the gate',()=>{
 const args={action:'context',tab_id:42,browser_instance_id:'thinkpad-chrome',max_chars:12000};
 assert.deepEqual(normalizeJohnReadArguments('browser.hosted.inspect',args),args);
 assert.throws(()=>normalizeJohnReadArguments('browser.hosted.inspect',{
  ...args,expected_url:'https://example.org/post'
 }),/john_read_arguments_invalid: expected_url is not accepted for action=context/);
});
