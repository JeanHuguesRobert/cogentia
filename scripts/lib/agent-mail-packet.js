/**
 * Private mail wake-up for an existing COP join. See cogentia#304.
 * Construct only inside an authenticated worker. The deployment resolves
 * binding, store and transport from one verified Principal/project, never
 * from the message. No model or MCP caller supplies these dependencies.
 */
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

  async function check(action, receipt) {
    requireThat(valid(receipt), 'invalid_receipt_reference');
    requireThat(await authorize(scope,action,receipt) === true, 'mail_packet_not_authorized');
    const view = projectParentJoin(store,join);
    requireThat(view.ok && view.children.some(c => c.child_ref === child_ref),
      'child_not_in_join');
    const source = store.eventByIdempotency(receipt);
    requireThat(source?.topic?.id === child_ref, 'missing_child_receipt');
  }

  return {
    thread,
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
      const notification = reportChildStateToParent(store,{
        parent_ref,child_ref,source_receipt_ref:m.receipt
      });
      if (!notification.ok) return notification;
      // Do not skip a duplicate. The previous worker may have died between
      // recording the notification and requesting the durable resume.
      await check('resume',m.receipt);
      const resume = await resumeParentJoin(store,{...join,execute});
      return {ok:resume.ok,thread,receipt_ref:notification.receipt_ref,
        duplicate:notification.duplicate,status:resume.status};
    }
  };
}
