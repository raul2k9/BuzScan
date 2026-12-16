const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const fs = require('node:fs');
const vm = require('node:vm');
const { io } = require('socket.io-client');
const Engine = require('./public/flash-engine');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const ack = (socket, event, data) => new Promise((resolve, reject) => socket.timeout(3000).emit(event, data, (error, result) => error ? reject(error) : resolve(result)));
const noData = (socket, event) => new Promise((resolve, reject) => socket.timeout(3000).emit(event, (error, result) => error ? reject(error) : resolve(result)));

test('shared engine: deterministic groups, phase, countdown, fireworks and blackout', () => {
  const state = { ...Engine.defaults, mode:'show', startAt:1000, seed:27 };
  assert.deepEqual(Engine.sample(state, 12, 1850), Engine.sample(state, 12, 1850));
  assert.equal(Engine.sample(state, 12, 999).active, false);
  assert.equal(Engine.sample(state, 12, 1000).active, true);
  const countdown = { ...state, mode:'countdown', countdownAt:10000 };
  assert.equal(Engine.sample(countdown, 12, 9001).countdown, 1);
  assert.equal(Engine.sample(countdown, 12, 10000).countdown, 0);
  assert.equal(Engine.sample(countdown, 12, 10000).fireworks, true);
  assert.equal(Engine.sample({ ...countdown, autoFireworks:false }, 12, 10000).fireworks, false);
  assert.equal(Engine.sample(countdown, 12, 40000).active, false);
  assert.equal(Engine.sample({ ...countdown, mode:'idle' }, 12, 10000).torch, false);
  assert.equal(Engine.sample({ ...state, torch:true, screen:false }, 12, 1000).level, 0);
  const colors = new Set(Array.from({ length:100 }, (_, i) => Engine.sample({ ...state, distribution:'random' }, i, 1000).color));
  assert(colors.size > 1);
  const steady = { ...state, pattern:'solid', distribution:'together' };
  assert.equal(Engine.sample(steady, 1, 1500).color, Engine.sample(steady, 999, 1500).color);
});

test('patterns stay within two torch pulses per second', () => {
  for (const pattern of Object.keys(Engine.patterns)) {
    const state = { ...Engine.defaults, mode:'show', pattern, torch:true, bpm:120, startAt:0 };
    let rising = 0, previous = false, previousRise = -Infinity;
    for (let time = 0; time < 10000; time += 5) {
      const on = Engine.sample(state, 5, time).torch;
      if (on && !previous) { assert(time - previousRise >= 500, pattern + ' pulses were too close'); previousRise = time; rising++; }
      previous = on;
    }
    assert(rising <= 20, pattern + ' exceeded the pulse cap');
  }
});

test('server: authenticated cues, late joins, clock sync, stats and buzzer isolation', { timeout:20000 }, async t => {
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const child = spawn(process.execPath, ['server.js'], { cwd:__dirname, env:{ ...process.env, PORT:String(port), ADMIN_USER:'flash-test', ADMIN_PASS:'local-test-only' }, stdio:['ignore','pipe','pipe'] });
  const clients = [];
  t.after(() => { clients.forEach(socket => socket.disconnect()); child.kill(); });
  await new Promise((resolve,reject) => { child.stdout.once('data',resolve); child.once('error',reject); child.once('exit',code=>reject(new Error('Server exited '+code))); });
  async function connect() {
    const socket = io('http://127.0.0.1:'+port, { forceNew:true, reconnection:false }); clients.push(socket);
    await new Promise((resolve,reject) => { socket.once('connect',resolve); socket.once('connect_error',reject); });
    return socket;
  }
  const base = 'http://127.0.0.1:'+port;
  for (const route of ['/flash','/flash.css','/flash-engine.js','/flash-audience.js','/flash-host.js','/admin']) assert.equal((await fetch(base+route)).status,200);
  const host = await connect(), audience = await connect();
  let buzzer; host.on('state:update',state=>buzzer=state);host.on('admin:authed',state=>buzzer=state);
  assert((await ack(audience,'admin:flash',{action:'play'})).error);
  assert((await ack(host,'admin:auth',{user:'flash-test',pass:'local-test-only'})).ok);
  const joined = await ack(audience,'flash:join',{token:'test-phone-a'});
  assert.equal(joined.state.mode,'idle'); assert.equal(buzzer.waiting.length,0);
  const clock = await noData(audience,'flash:clock'); assert(Math.abs(clock.serverTime-Date.now())<1000);
  for (const config of [{bpm:121},{bpm:null},{palette:['red']},{pattern:{toString:null}},{groups:2.5},{message:'x'.repeat(241)},{mode:'show'},{screen:'yes'}]) assert((await ack(host,'admin:flash',{action:'play',config})).error);
  const result = await ack(host,'admin:flash',{action:'play',config:{torch:true,pattern:'wave',distribution:'groups',message:'<b>literal message</b>'}});
  assert(result.ok); assert.equal(result.state.mode,'show'); assert(result.state.startAt>Date.now());
  const late = await connect(); const lateState = await ack(late,'flash:join',{token:'test-phone-b'});
  assert.equal(lateState.state.startAt,result.state.startAt);assert.equal(lateState.state.revision,result.state.revision);
  audience.emit('flash:ready',{ready:true,torch:true});await delay(50);
  const stats = await noData(host,'admin:flashGet');assert.equal(stats.stats.connected,2);assert.equal(stats.stats.ready,1);assert.equal(stats.stats.torches,1);
  let frameBroadcasts = 0; audience.on('flash:state',()=>frameBroadcasts++);await delay(300);assert.equal(frameBroadcasts,0);
  assert((await ack(host,'admin:flash',{action:'countdown',config:{countdownAt:Date.now()-1000}})).error);
  const countdown = await ack(host,'admin:flash',{action:'countdown',config:{countdownAt:Date.now()+5000,celebrationMessage:'WELCOME 2027'}});
  assert(countdown.ok);assert.equal(Engine.sample(countdown.state,joined.slot,countdown.state.countdownAt).message,'WELCOME 2027');
  const stopped = await ack(host,'admin:flash',{action:'blackout'});assert.equal(stopped.state.mode,'idle');assert.equal(Engine.sample(stopped.state,joined.slot,Date.now()).active,false);
  const fireworks = await ack(host,'admin:flash',{action:'fireworks'});assert.equal(fireworks.state.mode,'fireworks');
  const buzzerPlayer = await connect();await ack(buzzerPlayer,'player:join',{device:'Buzzer phone'});
  host.emit('admin:responseFeatures',{answering:false});host.emit('admin:arm',true);await delay(50);buzzerPlayer.emit('player:press');await delay(50);assert.equal(buzzer.players.length,1);assert.equal(buzzer.winnerId,buzzer.players[0].playerId);
  assert.equal((await noData(host,'admin:flashGet')).state.mode,'fireworks');
  await ack(host,'admin:flash',{action:'blackout'});await delay(30);assert.equal(buzzer.players.length,1);
  await ack(host,'admin:flash',{action:'play'});
  host.emit('admin:reset');await delay(30);assert.equal((await noData(host,'admin:flashGet')).state.mode,'show');
  const originalSlot = joined.slot; audience.disconnect();const reconnected = await connect();const recovered=await ack(reconnected,'flash:join',{token:'test-phone-a'});assert.equal(recovered.slot,originalSlot);
});

test('audience page loads without camera access before explicit opt-in', () => {
  const nodes = new Map(), handlers = {}, clicks = {};
  const context2d = { clearRect(){},fillRect(){} };
  const get = id => {
    if (!nodes.has(id)) nodes.set(id,{hidden:false,checked:false,style:{},textContent:'',classList:{toggle(){}},setAttribute(){},getContext:()=>context2d});
    return nodes.get(id);
  };
  const socket = { connected:true,on:(name,fn)=>handlers[name]=fn,emit(){},timeout(){return this} };
  let mediaRequests = 0, scheduled;
  const context = { StrikeFlash:Engine,io:()=>socket,document:{ getElementById:get,hidden:false,addEventListener:(name,fn)=>clicks[name]=fn },navigator:{ mediaDevices:{getUserMedia:()=>{mediaRequests++;return Promise.reject(new Error('test'));}} },matchMedia:()=>({matches:false}),performance:{now:()=>0},sessionStorage:{getItem:()=>null,setItem(){}},crypto:{randomUUID:()=> 'test-id'},setInterval(){},requestAnimationFrame:fn=>scheduled=fn,window:{addEventListener(){}},innerWidth:390,innerHeight:844,console };
  vm.createContext(context);vm.runInContext(fs.readFileSync(require.resolve('./public/flash-audience.js'),'utf8'),context);
  assert.equal(mediaRequests,0);get('joinShow').onclick();assert.equal(mediaRequests,0);assert.match(get('consentStatus').textContent,/accept/);
  get('joinGentle').onclick();assert.equal(mediaRequests,0);assert.equal(get('showConsent').hidden,true);
  scheduled(100);assert.equal(mediaRequests,0);get('phoneLeave').onclick();assert.equal(get('showConsent').hidden,false);
});
