/**
 * Private mail wake-up for an existing COP join. See cogentia#304.
 * Construct only inside an authenticated worker. The deployment resolves
 * binding, store and transport from one verified Principal/project, never
 * from the message. No model or MCP caller supplies these dependencies.
 */
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {projectParentJoin, reportChildStateToParent, resumeParentJoin}
  from '../../../inseme/packages/cop-core/src/packet-parent-continuations.js';

const profile = 'cop.mail-wake/v1';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const valid = s => typeof s === 'string' && /^[a-zA-Z0-9._:@/-]{1,256}$/.test(s);
function requireThat(value, code) {
  if (!value) throw new Error(code);
}

export function createMailPacketBridge({binding, store, mail, authorize, execute}) {
  const {principal,project,twin,parent_ref,join_id,child_ref,sender_ref,recipient_ref,from,to} = binding;
  const scope = Object.freeze({principal,project,twin,parent_ref,join_id,child_ref,sender_ref,recipient_ref,from,to});
  requireThat(Object.values(scope).every(valid) && typeof authorize === 'function' &&
    typeof execute === 'function', 'invalid_mail_packet_binding');
  const join = {parent_ref,join_id};
  // Addresses can change independently of the stable logical route.
  // One logical thread per join, independent of subject and JMAP account ids.
  const thread = digest([profile,principal,project,twin,parent_ref,join_id]);
  const route = digest([thread,child_ref,sender_ref,recipient_ref,from,to]);

  async function check(action, receipt, requireSource=true) {
    requireThat(valid(receipt), 'invalid_receipt_reference');
    requireThat(await authorize(scope,action,receipt) === true, 'mail_packet_not_authorized');
    const view = projectParentJoin(store,join);
    requireThat(view.ok && view.children.some(c => c.child_ref === child_ref),
      'child_not_in_join');
    if (!requireSource) return;
    const source = store.eventByIdempotency(receipt);
    requireThat(source?.topic?.id === child_ref, 'missing_child_receipt');
  }

  async function finish(receipt) {
    const notification = reportChildStateToParent(store,{
      parent_ref,child_ref,source_receipt_ref:receipt
    });
    if (!notification.ok) return notification;
    // Do not skip a duplicate. The previous worker may have died between
    // recording the notification and requesting the durable resume.
    await check('resume',receipt);
    const resume = await resumeParentJoin(store,{...join,execute});
    return {ok:resume.ok,thread,receipt_ref:notification.receipt_ref,
      duplicate:notification.duplicate,status:resume.status};
  }

  // A dispatch asks for work. Unlike a wake, its result need not exist yet.
  // The receiving host supplies the expected result key independently.
  const dispatch = receipt => JSON.stringify({profile:'cop.mail-dispatch/v1',thread,route,receipt});
  const checkpoint = receipt => 'mail-inbox:'+digest([route,receipt]);
  return {
    thread,
    async prepareDispatch(receipt) {
      await check('dispatch',receipt,false);
      return {from,to,subject:'COP / '+thread.slice(0,16),body:dispatch(receipt),
        correlation_id:digest(['dispatch',route,receipt])};
    },

    // Record a bounded cursor once, without storing the message body. Replaying
    // the same delivery after a crash does not require another mailbox read.
    async stageDispatch(message,receipt) {
      await check('stage',receipt,false);
      requireThat(valid(message?.id)&&message.from?.length===1&&message.from[0]?.email===from&&
        message.to?.length===1&&message.to[0]?.email===to&&
        typeof message.text==='string'&&Buffer.byteLength(message.text)<=1024&&
        message.text.trim()===dispatch(receipt),'mail_dispatch_mismatch');
      const id=checkpoint(receipt);
      const old=store.eventByIdempotency(id);
      if(!old) {
        const saved=store.append({topic_id:child_ref,event_type:'cop.event/v1',actor_id:recipient_ref,
          subject_ref:child_ref,visibility:'restricted',epistemic_status:'observed',idempotency_key:id,
          payload:{profile:'cop.mail-inbox/v1',thread,route,receipt,message_id:message.id,
            body_sha256:createHash('sha256').update(message.text.trim()).digest('hex')}});
        requireThat(saved.ok,'mail_checkpoint_failed');
        return {ok:true,checkpoint:id,duplicate:!!saved.duplicate};
      }
      return {ok:true,checkpoint:id,duplicate:true};
    },

    async retryDispatch(receipt,{waitMs=0,signal}={}) {
      requireThat(Number.isSafeInteger(waitMs)&&waitMs>=0&&waitMs<=30000,'invalid_dispatch_wait');
      signal?.throwIfAborted();
      await check('observe',receipt,false);
      const row=store.eventByIdempotency(checkpoint(receipt)),p=row?.payload;
      requireThat(row?.topic?.id===child_ref&&p?.profile==='cop.mail-inbox/v1'&&
        p.thread===thread&&p.route===route&&p.receipt===receipt&&valid(p.message_id)&&
        p.body_sha256===createHash('sha256').update(dispatch(receipt)).digest('hex'),
        'missing_mail_checkpoint');
      // A caller may wait for a local commit. Never hold a SQLite transaction
      // or repeat a mailbox read while the child is still running.
      const deadline=performance.now()+waitMs;
      let source=store.eventByIdempotency(receipt);
      while(!source&&performance.now()<deadline){
        await delay(Math.min(200,Math.max(1,deadline-performance.now())),undefined,{signal});
        source=store.eventByIdempotency(receipt);
      }
      signal?.throwIfAborted();
      if(!source)return {ok:true,status:'waiting_for_receipt',thread};
      if(waitMs)await check('observe',receipt);
      requireThat(source.topic?.id===child_ref,'missing_child_receipt');
      requireThat(source.parent_event_ids?.includes(row.event_id)&&
        await authorize(scope,'verify',receipt,p)===true,'mail_receipt_unverified');
      return finish(receipt);
    },
    // Existing agent.mail.send enforces the separate transport grant.
    // Send once per receipt. Reconcile ambiguous submission before any retry.
    async send(receipt) {
      await check('notify',receipt);
      const body = JSON.stringify({profile,thread,route,receipt});
      return mail.send({from,to,subject:'COP / '+thread.slice(0,16),body,
        correlation_id:digest([route,receipt])});
    },

    // Input is one message from agent.mail.receive. Never infer completion,
    // authority, a callback or a storage endpoint from an email.
    async accept(message) {
      const text = message?.text;
      requireThat(typeof text === 'string' && Buffer.byteLength(text) <= 1024,
        'invalid_mail_packet');
      let m;
      try { m = JSON.parse(text); } catch { throw new Error('invalid_mail_packet'); }
      requireThat(m?.profile === profile && m.thread === thread && m.route === route &&
        Object.keys(m).length === 4 && message.from?.length === 1 &&
        message.from[0]?.email === from && message.to?.length === 1 &&
        message.to[0]?.email === to, 'mail_packet_route_mismatch');
      await check('observe',m.receipt);
      return finish(m.receipt);
    }
  };
}
